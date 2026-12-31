import { useCallback, useEffect, useRef, useState } from "react";
import { useSearchParams } from "react-router-dom";
import {
  LuArrowLeft,
  LuBold,
  LuCode,
  LuPenLine,
  LuEye,
  LuFileText,
  LuHeading2,
  LuHeading3,
  LuImagePlus,
  LuItalic,
  LuLink as LinkIcon,
  LuLoaderCircle,
  LuPlus,
  LuRefreshCw,
  LuSearch,
  LuTable as TableIcon,
  LuTag,
  LuTrash2,
  LuUpload,
  LuUser,
  LuX,
} from "react-icons/lu";
import { Badge, Button, Card, Input, Select, Textarea } from "../components/ui";
import { useAuth } from "../context/AuthContext";
import { adminApi, resolveMediaUrl } from "../lib/api";
import { formatDate } from "../lib/format";
import type { BlogPost, BlogPostStatus } from "../types/admin";

function slugifyTitle(raw: string): string {
  return raw
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 200);
}

type TableAlign = "left" | "center" | "right";

function splitMarkdownTableRow(line: string): string[] {
  let trimmed = line.trim();
  if (trimmed.startsWith("|")) trimmed = trimmed.slice(1);
  if (trimmed.endsWith("|") && !trimmed.endsWith("\\|")) trimmed = trimmed.slice(0, -1);

  const cells: string[] = [];
  let current = "";
  for (let i = 0; i < trimmed.length; i++) {
    const ch = trimmed[i];
    if (ch === "\\" && trimmed[i + 1] === "|") {
      current += "|";
      i++;
    } else if (ch === "|") {
      cells.push(current.trim());
      current = "";
    } else {
      current += ch;
    }
  }
  cells.push(current.trim());
  return cells;
}

function parseTableAlignments(separatorLine: string): TableAlign[] | null {
  if (!separatorLine.includes("|")) return null;
  const cells = splitMarkdownTableRow(separatorLine);
  if (cells.length === 0) return null;
  const aligns: TableAlign[] = [];
  for (const cell of cells) {
    const cleaned = cell.replace(/\s+/g, "");
    if (!/^:?-{1,}:?$/.test(cleaned)) return null;
    if (cleaned.startsWith(":") && cleaned.endsWith(":")) {
      aligns.push("center");
    } else if (cleaned.endsWith(":")) {
      aligns.push("right");
    } else {
      aligns.push("left");
    }
  }
  return aligns;
}

function escapeTableCell(value: string): string {
  return value.replace(/\r?\n/g, " ").replace(/\|/g, "\\|").trim();
}

function buildMarkdownTable(headers: string[], rows: string[][], alignments: TableAlign[]): string {
  const colCount = headers.length;
  const headerLine = `| ${headers.map((h, i) => escapeTableCell(h) || `Column ${i + 1}`).join(" | ")} |`;
  const sepLine = `| ${alignments
    .slice(0, colCount)
    .map((align) => {
      if (align === "center") return ":---:";
      if (align === "right") return "---:";
      return "---";
    })
    .join(" | ")} |`;
  const bodyLines = rows.map((row) => {
    const cells = Array.from({ length: colCount }, (_, i) => escapeTableCell(row[i] ?? ""));
    return `| ${cells.join(" | ")} |`;
  });
  return [headerLine, sepLine, ...bodyLines].join("\n");
}

function renderMarkdownPreview(markdown: string): string {
  const escapeHtml = (str: string) =>
    str
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");

  const lines = markdown.split("\n");
  const out: string[] = [];
  let inCodeBlock = false;
  let codeLines: string[] = [];

  const formatInline = (text: string) => {
    let html = escapeHtml(text);
    html = html.replace(/!\[([^\]]*)\]\(([^)]+)\)/g, (_m, alt, src) => {
      const resolved = resolveMediaUrl(src.trim());
      return `<img src="${escapeHtml(resolved)}" alt="${escapeHtml(alt)}" class="my-4 max-h-96 rounded-xl border border-slate-200 object-contain" />`;
    });
    html = html.replace(/\[([^\]]+)\]\(([^)]+)\)/g, '<a href="$2" target="_blank" rel="noreferrer" class="text-primary underline">$1</a>');
    html = html.replace(/`([^`]+)`/g, '<code class="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-xs text-slate-800">$1</code>');
    html = html.replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>");
    html = html.replace(/\*([^*]+)\*/g, "<em>$1</em>");
    return html;
  };

  const alignClass = (align: TableAlign) => {
    if (align === "center") return "text-center";
    if (align === "right") return "text-right";
    return "text-left";
  };

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (line.trim().startsWith("```")) {
      if (inCodeBlock) {
        out.push(
          `<pre class="my-4 overflow-x-auto rounded-xl bg-slate-900 p-4 font-mono text-xs text-slate-100"><code>${escapeHtml(codeLines.join("\n"))}</code></pre>`,
        );
        codeLines = [];
        inCodeBlock = false;
      } else {
        inCodeBlock = true;
      }
      continue;
    }

    if (inCodeBlock) {
      codeLines.push(line);
      continue;
    }

    const trimmed = line.trim();
    const nextLine = lines[i + 1];
    const alignments =
      trimmed.includes("|") && nextLine !== undefined ? parseTableAlignments(nextLine) : null;

    if (alignments) {
      const headers = splitMarkdownTableRow(trimmed);
      const colCount = Math.max(headers.length, alignments.length);
      const bodyRows: string[][] = [];
      i += 1; // skip separator line
      while (i + 1 < lines.length) {
        const candidate = lines[i + 1].trim();
        if (!candidate || !candidate.includes("|")) break;
        bodyRows.push(splitMarkdownTableRow(candidate));
        i += 1;
      }

      const thead = `<thead class="bg-slate-100/80"><tr>${Array.from({ length: colCount }, (_, colIdx) => {
        const align = alignments[colIdx] || "left";
        return `<th class="border-b border-slate-200 px-3 py-2 text-xs font-semibold text-slate-700 ${alignClass(align)}">${formatInline(headers[colIdx] ?? "")}</th>`;
      }).join("")}</tr></thead>`;

      const tbody =
        bodyRows.length > 0
          ? `<tbody class="divide-y divide-slate-200 bg-white dark:divide-slate-700 dark:bg-slate-900">${bodyRows
              .map(
                (row) =>
                  `<tr class="hover:bg-slate-50/70 dark:hover:bg-slate-800/50">${Array.from({ length: colCount }, (_, colIdx) => {
                    const align = alignments[colIdx] || "left";
                    return `<td class="px-3 py-2 text-xs text-slate-700 dark:text-slate-300 ${alignClass(align)}">${formatInline(row[colIdx] ?? "")}</td>`;
                  }).join("")}</tr>`,
              )
              .join("")}</tbody>`
          : "";

      out.push(
        `<div class="my-4 overflow-x-auto rounded-xl border border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-900"><table class="min-w-full border-collapse">${thead}${tbody}</table></div>`,
      );
      continue;
    }

    if (!trimmed) {
      out.push('<div class="h-3"></div>');
    } else if (trimmed.startsWith("### ")) {
      out.push(`<h3 class="mt-5 mb-2 text-lg font-bold text-slate-900">${formatInline(trimmed.slice(4))}</h3>`);
    } else if (trimmed.startsWith("## ")) {
      out.push(`<h2 class="mt-6 mb-2 text-xl font-bold text-slate-900">${formatInline(trimmed.slice(3))}</h2>`);
    } else if (trimmed.startsWith("# ")) {
      out.push(`<h1 class="mt-6 mb-3 text-2xl font-bold text-slate-900">${formatInline(trimmed.slice(2))}</h1>`);
    } else if (trimmed.startsWith("> ")) {
      out.push(`<blockquote class="my-3 border-l-4 border-blue-500 bg-blue-50/50 py-2 pl-4 text-sm italic text-slate-700 dark:bg-blue-950/40 dark:text-slate-300">${formatInline(trimmed.slice(2))}</blockquote>`);
    } else if (trimmed.startsWith("- ") || trimmed.startsWith("* ")) {
      out.push(`<li class="ml-5 list-disc text-sm leading-relaxed text-slate-700">${formatInline(trimmed.slice(2))}</li>`);
    } else {
      out.push(`<p class="text-sm leading-relaxed text-slate-700">${formatInline(line)}</p>`);
    }
  }

  return out.join("\n");
}

export function BlogPage() {
  const { admin } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const initialSearch = searchParams.get("search") || "";
  const initialStatusRaw = searchParams.get("status") || "";
  const initialStatus: "" | BlogPostStatus =
    initialStatusRaw === "draft" || initialStatusRaw === "published" ? initialStatusRaw : "";
  const initialTag = searchParams.get("tag") || "";
  const initialPage = Math.max(1, parseInt(searchParams.get("page") || "1", 10) || 1);

  const [posts, setPosts] = useState<BlogPost[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPageState] = useState(initialPage);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [search, setSearchState] = useState(initialSearch);
  const [statusFilter, setStatusFilterState] = useState<"" | BlogPostStatus>(initialStatus);
  const [tagFilter, setTagFilterState] = useState(initialTag);

  const syncUrl = useCallback(
    (next: { search?: string; status?: "" | BlogPostStatus; tag?: string; page?: number }) => {
      const s = next.search ?? search;
      const st = next.status ?? statusFilter;
      const tg = next.tag ?? tagFilter;
      const p = next.page ?? page;
      const params = new URLSearchParams();
      if (s) params.set("search", s);
      if (st) params.set("status", st);
      if (tg) params.set("tag", tg);
      if (p > 1) params.set("page", String(p));
      setSearchParams(params, { replace: true });
    },
    [search, statusFilter, tagFilter, page, setSearchParams],
  );

  const setSearch = (next: string) => {
    setSearchState(next);
    setPageState(1);
    syncUrl({ search: next, page: 1 });
  };
  const setStatusFilter = (next: "" | BlogPostStatus) => {
    setStatusFilterState(next);
    setPageState(1);
    syncUrl({ status: next, page: 1 });
  };
  const setTagFilter = (next: string) => {
    setTagFilterState(next);
    setPageState(1);
    syncUrl({ tag: next, page: 1 });
  };
  const setPage = (next: number | ((prev: number) => number)) => {
    const resolved = typeof next === "function" ? next(page) : next;
    setPageState(resolved);
    syncUrl({ page: resolved });
  };

  // Editor state
  const [mode, setMode] = useState<"list" | "editor">("list");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [title, setTitle] = useState("");
  const [slug, setSlug] = useState("");
  const [slugTouched, setSlugTouched] = useState(false);
  const [excerpt, setExcerpt] = useState("");
  const [content, setContent] = useState("");
  const [coverImageUrl, setCoverImageUrl] = useState("");
  const [tags, setTags] = useState<string[]>([]);
  const [tagInput, setTagInput] = useState("");
  const [status, setStatus] = useState<BlogPostStatus>("draft");
  const [authorName, setAuthorName] = useState("");
  const [editorTab, setEditorTab] = useState<"write" | "preview">("write");

  const [saving, setSaving] = useState(false);
  const [uploadingCover, setUploadingCover] = useState(false);
  const [uploadingContentImage, setUploadingContentImage] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  // Table builder modal state
  const [tableModalOpen, setTableModalOpen] = useState(false);
  const [tableHeaders, setTableHeaders] = useState<string[]>(["Header 1", "Header 2", "Header 3"]);
  const [tableAlignments, setTableAlignments] = useState<TableAlign[]>(["left", "left", "left"]);
  const [tableRows, setTableRows] = useState<string[][]>([
    ["", "", ""],
    ["", "", ""],
  ]);

  const coverInputRef = useRef<HTMLInputElement>(null);
  const contentImageInputRef = useRef<HTMLInputElement>(null);
  const contentTextareaRef = useRef<HTMLTextAreaElement>(null);

  const fetchPosts = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await adminApi.listBlogPosts({
        page,
        limit: 12,
        status: statusFilter || undefined,
        tag: tagFilter.trim() || undefined,
        search: search.trim() || undefined,
      });
      setPosts(res.posts || []);
      setTotal(res.total || 0);
      setTotalPages(res.total_pages || 1);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load blog posts");
    } finally {
      setLoading(false);
    }
  }, [page, statusFilter, tagFilter, search]);

  useEffect(() => {
    void fetchPosts();
  }, [fetchPosts]);

  const openCreate = () => {
    setEditingId(null);
    setTitle("");
    setSlug("");
    setSlugTouched(false);
    setExcerpt("");
    setContent("");
    setCoverImageUrl("");
    setTags([]);
    setTagInput("");
    setStatus("draft");
    setAuthorName(admin?.name || admin?.email || "Admin");
    setEditorTab("write");
    setError(null);
    setMode("editor");
  };

  const openEdit = (post: BlogPost) => {
    setEditingId(post.id);
    setTitle(post.title);
    setSlug(post.slug);
    setSlugTouched(true);
    setExcerpt(post.excerpt || "");
    setContent(post.content || "");
    setCoverImageUrl(post.cover_image_url || "");
    setTags(post.tags || []);
    setTagInput("");
    setStatus(post.status);
    setAuthorName(post.author_name || admin?.name || "Admin");
    setEditorTab("write");
    setError(null);
    setMode("editor");
  };

  const handleTitleChange = (val: string) => {
    setTitle(val);
    if (!slugTouched) {
      setSlug(slugifyTitle(val));
    }
  };

  const addTag = (raw: string) => {
    const cleaned = raw.trim().toLowerCase().replace(/^#+/, "");
    if (!cleaned) return;
    if (!tags.includes(cleaned)) {
      setTags((prev) => [...prev, cleaned]);
    }
    setTagInput("");
  };

  const handleTagKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter" || e.key === ",") {
      e.preventDefault();
      addTag(tagInput);
    } else if (e.key === "Backspace" && !tagInput && tags.length > 0) {
      setTags((prev) => prev.slice(0, -1));
    }
  };

  const insertAtCursor = (snippet: string) => {
    const el = contentTextareaRef.current;
    if (!el) {
      setContent((prev) => prev + snippet);
      return;
    }
    const start = el.selectionStart ?? content.length;
    const end = el.selectionEnd ?? content.length;
    const next = content.slice(0, start) + snippet + content.slice(end);
    setContent(next);
    requestAnimationFrame(() => {
      el.focus();
      const pos = start + snippet.length;
      el.setSelectionRange(pos, pos);
    });
  };

  const wrapSelection = (before: string, after: string, placeholder: string) => {
    const el = contentTextareaRef.current;
    if (!el) {
      setContent((prev) => `${prev}${before}${placeholder}${after}`);
      return;
    }
    const start = el.selectionStart ?? content.length;
    const end = el.selectionEnd ?? content.length;
    const selected = content.slice(start, end) || placeholder;
    const next = content.slice(0, start) + before + selected + after + content.slice(end);
    setContent(next);
    requestAnimationFrame(() => {
      el.focus();
      el.setSelectionRange(start + before.length, start + before.length + selected.length);
    });
  };

  const handleCoverUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setUploadingCover(true);
    setError(null);
    try {
      const uploaded = await adminApi.uploadBlogMedia(file);
      setCoverImageUrl(uploaded.url);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to upload cover image");
    } finally {
      setUploadingCover(false);
    }
  };

  const handleContentImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setUploadingContentImage(true);
    setError(null);
    try {
      const uploaded = await adminApi.uploadBlogMedia(file);
      const alt = file.name.replace(/\.[^/.]+$/, "") || "image";
      insertAtCursor(`\n![${alt}](${uploaded.url})\n`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to upload image");
    } finally {
      setUploadingContentImage(false);
    }
  };

  const openTableBuilder = () => {
    setTableHeaders(["Header 1", "Header 2", "Header 3"]);
    setTableAlignments(["left", "left", "left"]);
    setTableRows([
      ["", "", ""],
      ["", "", ""],
    ]);
    setTableModalOpen(true);
  };

  const handleAddTableColumn = () => {
    setTableHeaders((prev) => [...prev, `Header ${prev.length + 1}`]);
    setTableAlignments((prev) => [...prev, "left"]);
    setTableRows((prev) => prev.map((row) => [...row, ""]));
  };

  const handleRemoveTableColumn = (colIndex: number) => {
    if (tableHeaders.length <= 1) return;
    setTableHeaders((prev) => prev.filter((_, i) => i !== colIndex));
    setTableAlignments((prev) => prev.filter((_, i) => i !== colIndex));
    setTableRows((prev) => prev.map((row) => row.filter((_, i) => i !== colIndex)));
  };

  const handleAddTableRow = () => {
    setTableRows((prev) => [...prev, Array.from({ length: tableHeaders.length }, () => "")]);
  };

  const handleRemoveTableRow = (rowIndex: number) => {
    if (tableRows.length <= 1) return;
    setTableRows((prev) => prev.filter((_, i) => i !== rowIndex));
  };

  const handleCycleAlignment = (colIndex: number) => {
    const order: TableAlign[] = ["left", "center", "right"];
    setTableAlignments((prev) =>
      prev.map((align, i) => {
        if (i !== colIndex) return align;
        const nextIdx = (order.indexOf(align) + 1) % order.length;
        return order[nextIdx];
      }),
    );
  };

  const handleInsertTable = () => {
    const markdownTable = buildMarkdownTable(tableHeaders, tableRows, tableAlignments);
    const prefix = content.length > 0 && !content.endsWith("\n") ? "\n\n" : "\n";
    insertAtCursor(`${prefix}${markdownTable}\n\n`);
    setEditorTab("write");
    setTableModalOpen(false);
  };

  const handleSave = async (targetStatus?: BlogPostStatus) => {
    if (!title.trim()) {
      setError("Title is required");
      return;
    }
    if (!content.trim()) {
      setError("Content is required");
      return;
    }
    const finalStatus = targetStatus ?? status;
    const pendingTag = tagInput.trim().toLowerCase().replace(/^#+/, "");
    const finalTags = pendingTag && !tags.includes(pendingTag) ? [...tags, pendingTag] : tags;

    setSaving(true);
    setError(null);
    try {
      const payload = {
        title: title.trim(),
        slug: slug.trim() || undefined,
        excerpt: excerpt.trim() || undefined,
        content: content.trim(),
        cover_image_url: coverImageUrl.trim() || undefined,
        tags: finalTags,
        status: finalStatus,
      };
      if (editingId) {
        await adminApi.updateBlogPost(editingId, payload);
      } else {
        await adminApi.createBlogPost(payload);
      }
      setMode("list");
      await fetchPosts();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save blog post");
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (post: BlogPost) => {
    if (!window.confirm(`Delete blog post "${post.title}"?`)) return;
    setDeletingId(post.id);
    setError(null);
    try {
      await adminApi.deleteBlogPost(post.id);
      await fetchPosts();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to delete blog post");
    } finally {
      setDeletingId(null);
    }
  };

  const handleTogglePublish = async (post: BlogPost) => {
    const nextStatus: BlogPostStatus = post.status === "published" ? "draft" : "published";
    try {
      await adminApi.updateBlogPost(post.id, {
        title: post.title,
        slug: post.slug,
        excerpt: post.excerpt,
        content: post.content,
        cover_image_url: post.cover_image_url,
        tags: post.tags,
        status: nextStatus,
      });
      await fetchPosts();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to update post status");
    }
  };

  if (mode === "editor") {
    return (
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <Button
              variant="outline"
              size="md"
              onClick={() => setMode("list")}
              className="px-3"
            >
              <LuArrowLeft className="h-4 w-4" />
              Back
            </Button>
            <div>
              <h1 className="text-xl font-bold text-slate-900 dark:text-slate-100">
                {editingId ? "Edit Blog Post" : "New Blog Post"}
              </h1>
              <div className="mt-0.5 flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
                <LuUser className="h-3.5 w-3.5 text-primary" />
                <span>
                  Author: <strong className="text-slate-700 dark:text-slate-300">{authorName}</strong> (from login)
                </span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <Select
              value={status}
              onChange={(e) => setStatus(e.target.value as BlogPostStatus)}
              className="font-medium"
            >
              <option value="draft">Draft</option>
              <option value="published">Published</option>
            </Select>
            <Button
              variant="outline"
              size="md"
              disabled={saving}
              onClick={() => void handleSave("draft")}
              className="font-semibold"
            >
              Save Draft
            </Button>
            <Button
              variant="primary"
              size="md"
              disabled={saving}
              onClick={() => void handleSave("published")}
              className="font-semibold"
            >
              {saving && <LuLoaderCircle className="h-4 w-4 animate-spin" />}
              {editingId ? "Save & Publish" : "Publish Post"}
            </Button>
          </div>
        </div>

        {error && (
          <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/50 dark:text-rose-300">
            {error}
          </div>
        )}

        <div className="grid gap-6 lg:grid-cols-3">
          {/* Main editor */}
          <div className="space-y-4 lg:col-span-2">
            <Card padded={false} className="p-5 space-y-4">
              <div>
                <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  Title
                </label>
                <Input
                  type="text"
                  value={title}
                  onChange={(e) => handleTitleChange(e.target.value)}
                  placeholder="Write a clear, engaging title..."
                  className="rounded-xl py-2.5 text-base font-semibold"
                />
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    Slug
                  </label>
                  <Input
                    type="text"
                    value={slug}
                    onChange={(e) => {
                      setSlugTouched(true);
                      setSlug(e.target.value);
                    }}
                    placeholder="auto-generated-from-title"
                    className="rounded-xl font-mono text-xs text-slate-700 dark:text-slate-300"
                  />
                </div>
                <div>
                  <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    Excerpt
                  </label>
                  <Input
                    type="text"
                    value={excerpt}
                    onChange={(e) => setExcerpt(e.target.value)}
                    placeholder="Short summary shown in blog cards..."
                    className="rounded-xl text-slate-700 dark:text-slate-300"
                  />
                </div>
              </div>

              {/* Markdown Content Editor */}
              <div>
                <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 p-1">
                    <button
                      type="button"
                      onClick={() => wrapSelection("## ", "", "Heading 2")}
                      title="Heading 2"
                      aria-label="Heading 2"
                      className="rounded p-1.5 text-slate-600 hover:bg-white hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100"
                    >
                      <LuHeading2 className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => wrapSelection("### ", "", "Heading 3")}
                      title="Heading 3"
                      aria-label="Heading 3"
                      className="rounded p-1.5 text-slate-600 hover:bg-white hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100"
                    >
                      <LuHeading3 className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => wrapSelection("**", "**", "bold text")}
                      title="Bold"
                      aria-label="Bold"
                      className="rounded p-1.5 text-slate-600 hover:bg-white hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100"
                    >
                      <LuBold className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => wrapSelection("*", "*", "italic text")}
                      title="Italic"
                      aria-label="Italic"
                      className="rounded p-1.5 text-slate-600 hover:bg-white hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100"
                    >
                      <LuItalic className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => wrapSelection("`", "`", "code")}
                      title="Inline Code"
                      aria-label="Inline code"
                      className="rounded p-1.5 text-slate-600 hover:bg-white hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100"
                    >
                      <LuCode className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => wrapSelection("[", "](https://)", "link text")}
                      title="Link"
                      aria-label="Insert link"
                      className="rounded p-1.5 text-slate-600 hover:bg-white hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100"
                    >
                      <LinkIcon className="h-4 w-4" />
                    </button>
                    <div className="mx-1 h-4 w-px bg-slate-200" />
                    <button
                      type="button"
                      onClick={openTableBuilder}
                      title="Insert Table"
                      className="inline-flex items-center gap-1.5 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1 text-xs font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-100"
                    >
                      <TableIcon className="h-3.5 w-3.5" />
                      Insert Table
                    </button>
                    <button
                      type="button"
                      disabled={uploadingContentImage}
                      onClick={() => contentImageInputRef.current?.click()}
                      className="inline-flex items-center gap-1.5 rounded bg-primary px-2.5 py-1 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
                    >
                      {uploadingContentImage ? (
                        <LuLoaderCircle className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <LuImagePlus className="h-3.5 w-3.5" />
                      )}
                      Insert Image
                    </button>
                    <input
                      ref={contentImageInputRef}
                      type="file"
                      accept="image/jpeg,image/png,image/webp,image/gif"
                      onChange={handleContentImageUpload}
                      className="hidden"
                    />
                  </div>

                  <div className="inline-flex rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 p-0.5 text-xs font-semibold">
                    <button
                      type="button"
                      onClick={() => setEditorTab("write")}
                      className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 ${
                        editorTab === "write" ? "bg-white text-slate-900 shadow-xs dark:bg-slate-800 dark:text-slate-100" : "text-slate-500 dark:text-slate-400"
                      }`}
                    >
                      <LuPenLine className="h-3.5 w-3.5" />
                      Write
                    </button>
                    <button
                      type="button"
                      onClick={() => setEditorTab("preview")}
                      className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 ${
                        editorTab === "preview" ? "bg-white text-slate-900 shadow-xs dark:bg-slate-800 dark:text-slate-100" : "text-slate-500 dark:text-slate-400"
                      }`}
                    >
                      <LuEye className="h-3.5 w-3.5" />
                      Preview
                    </button>
                  </div>
                </div>

                {editorTab === "write" ? (
                  <Textarea
                    ref={contentTextareaRef}
                    rows={16}
                    value={content}
                    onChange={(e) => setContent(e.target.value)}
                    placeholder="Write your blog content in Markdown... Click 'Insert Image' to upload and embed images directly into your post."
                    className="rounded-xl p-3.5 font-mono leading-relaxed text-slate-800 dark:text-slate-200"
                  />
                ) : (
                  <div
                    className="min-h-[380px] rounded-xl border border-slate-200 bg-slate-50/40 p-5 dark:border-slate-700 dark:bg-slate-950/60"
                    dangerouslySetInnerHTML={{
                      __html: content.trim()
                        ? renderMarkdownPreview(content)
                        : '<p class="text-sm text-slate-400">Nothing to preview yet.</p>',
                    }}
                  />
                )}
              </div>
            </Card>
          </div>

          {/* Sidebar: Cover Image & Tags */}
          <div className="space-y-4">
            {/* Cover Image */}
            <Card padded={false} className="p-5 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  Cover Image
                </span>
                {coverImageUrl && (
                  <button
                    type="button"
                    onClick={() => setCoverImageUrl("")}
                    className="text-xs font-medium text-rose-600 hover:underline"
                  >
                    Remove
                  </button>
                )}
              </div>

              {coverImageUrl ? (
                <div className="overflow-hidden rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60">
                  <img
                    src={resolveMediaUrl(coverImageUrl)}
                    alt="Cover preview"
                    className="h-44 w-full object-cover"
                  />
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => coverInputRef.current?.click()}
                  disabled={uploadingCover}
                  className="flex h-40 w-full flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed border-slate-200 bg-slate-50/60 text-slate-500 transition hover:border-blue-400 hover:bg-blue-50/40 hover:text-primary dark:border-slate-700 dark:bg-slate-950/50 dark:text-slate-400 dark:hover:border-blue-500/70 dark:hover:bg-blue-500/10"
                >
                  {uploadingCover ? (
                    <LuLoaderCircle className="h-6 w-6 animate-spin" />
                  ) : (
                    <LuUpload className="h-6 w-6" />
                  )}
                  <span className="text-xs font-semibold">
                    {uploadingCover ? "Uploading..." : "Upload Cover Image"}
                  </span>
                  <span className="text-micro text-slate-400">JPG, PNG, WEBP, GIF (max 5MB)</span>
                </button>
              )}

              <input
                ref={coverInputRef}
                type="file"
                accept="image/jpeg,image/png,image/webp,image/gif"
                onChange={handleCoverUpload}
                className="hidden"
              />

              <div className="flex gap-2">
                <Input
                  type="text"
                  inputSize="sm"
                  value={coverImageUrl}
                  onChange={(e) => setCoverImageUrl(e.target.value)}
                  placeholder="Or paste image URL..."
                  className="text-slate-700 dark:text-slate-300"
                />
                {coverImageUrl && (
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => coverInputRef.current?.click()}
                    disabled={uploadingCover}
                    className="shrink-0 px-2.5"
                  >
                    Replace
                  </Button>
                )}
              </div>
            </Card>

            {/* Tags */}
            <Card padded={false} className="p-5 space-y-3">
              <div className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                <LuTag className="h-3.5 w-3.5" />
                Tags
              </div>

              <div className="flex flex-wrap gap-1.5">
                {tags.map((tag) => (
                  <span
                    key={tag}
                    className="inline-flex items-center gap-1 rounded-full bg-blue-50 px-2.5 py-1 text-xs font-semibold text-blue-700 dark:bg-blue-500/15 dark:text-blue-300"
                  >
                    #{tag}
                    <button
                      type="button"
                      onClick={() => setTags((prev) => prev.filter((t) => t !== tag))}
                      className="rounded-full p-0.5 hover:bg-blue-100"
                      aria-label={`Remove ${tag}`}
                    >
                      <LuX className="h-3 w-3" />
                    </button>
                  </span>
                ))}
              </div>

              <div className="flex gap-2">
                <Input
                  type="text"
                  inputSize="sm"
                  value={tagInput}
                  onChange={(e) => setTagInput(e.target.value)}
                  onKeyDown={handleTagKeyDown}
                  placeholder="Type tag and press Enter..."
                  className="text-slate-700 dark:text-slate-300"
                />
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => addTag(tagInput)}
                  className="shrink-0 bg-slate-50 dark:bg-slate-800/60 font-semibold hover:bg-slate-100"
                >
                  Add
                </Button>
              </div>
            </Card>
          </div>
        </div>

        {tableModalOpen && (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs"
            role="dialog"
            aria-modal="true"
            aria-labelledby="table-builder-title"
          >
            <div className="flex max-h-[85vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-xl">
              <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-700 px-5 py-4">
                <div className="flex items-center gap-2.5">
                  <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-blue-50 text-primary dark:bg-blue-500/15 dark:text-blue-400">
                    <TableIcon className="h-4.5 w-4.5" />
                  </div>
                  <div>
                    <h2 id="table-builder-title" className="text-base font-bold text-slate-900 dark:text-slate-100">
                      Insert Table
                    </h2>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      {tableHeaders.length} columns × {tableRows.length} rows — inserted as Markdown table
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setTableModalOpen(false)}
                  className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
                  aria-label="Close table builder"
                >
                  <LuX className="h-5 w-5" />
                </button>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 bg-slate-50/70 px-5 py-2.5 dark:border-slate-800 dark:bg-slate-800/50">
                <div className="flex flex-wrap items-center gap-2">
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={handleAddTableRow}
                    className="px-2.5 font-semibold hover:bg-slate-100"
                  >
                    <LuPlus className="h-3.5 w-3.5" />
                    Add Row
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={handleAddTableColumn}
                    className="px-2.5 font-semibold hover:bg-slate-100"
                  >
                    <LuPlus className="h-3.5 w-3.5" />
                    Add Column
                  </Button>
                </div>
                <span className="text-micro text-slate-500 dark:text-slate-400">
                  Tip: Click alignment badge (L/C/R) to change column alignment
                </span>
              </div>

              <div className="flex-1 overflow-auto p-5">
                <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-700">
                  <table className="min-w-full border-collapse">
                    <thead className="bg-slate-100/80">
                      <tr>
                        {tableHeaders.map((header, colIdx) => {
                          const align = tableAlignments[colIdx] || "left";
                          const alignLabel = align === "center" ? "C" : align === "right" ? "R" : "L";
                          return (
                            <th key={colIdx} className="min-w-[150px] border-r border-b border-slate-200 dark:border-slate-700 p-2 last:border-r-0">
                              <div className="mb-1.5 flex items-center justify-between gap-1">
                                <button
                                  type="button"
                                  onClick={() => handleCycleAlignment(colIdx)}
                                  title={`Alignment: ${align} (click to cycle)`}
                                  className="rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-1.5 py-0.5 font-mono text-nano font-bold text-slate-600 dark:text-slate-400 hover:bg-blue-50 hover:text-primary"
                                >
                                  {alignLabel}
                                </button>
                                <button
                                  type="button"
                                  disabled={tableHeaders.length <= 1}
                                  onClick={() => handleRemoveTableColumn(colIdx)}
                                  title="Remove column"
                                  aria-label={`Remove column ${colIdx + 1}`}
                                  className="rounded p-0.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600 disabled:opacity-30 dark:hover:bg-rose-950/50 dark:hover:text-rose-400"
                                >
                                  <LuTrash2 className="h-3.5 w-3.5" />
                                </button>
                              </div>
                              <Input
                                type="text"
                                inputSize="sm"
                                value={header}
                                onChange={(e) => {
                                  const val = e.target.value;
                                  setTableHeaders((prev) => prev.map((h, i) => (i === colIdx ? val : h)));
                                }}
                                placeholder={`Header ${colIdx + 1}`}
                                className="font-semibold"
                              />
                            </th>
                          );
                        })}
                        <th className="w-10 border-b border-slate-200 dark:border-slate-700 bg-slate-100/80" />
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200 dark:divide-slate-700 bg-white dark:bg-slate-900">
                      {tableRows.map((row, rowIdx) => (
                        <tr key={rowIdx}>
                          {tableHeaders.map((_h, colIdx) => (
                            <td key={colIdx} className="border-r border-slate-200 dark:border-slate-700 p-2 last:border-r-0">
                              <Input
                                type="text"
                                inputSize="sm"
                                value={row[colIdx] ?? ""}
                                onChange={(e) => {
                                  const val = e.target.value;
                                  setTableRows((prev) =>
                                    prev.map((r, rIdx) =>
                                      rIdx === rowIdx ? r.map((c, cIdx) => (cIdx === colIdx ? val : c)) : r,
                                    ),
                                  );
                                }}
                                placeholder={`Row ${rowIdx + 1}, Col ${colIdx + 1}`}
                                className="text-slate-700 dark:text-slate-300"
                              />
                            </td>
                          ))}
                          <td className="p-2 text-center">
                            <button
                              type="button"
                              disabled={tableRows.length <= 1}
                              onClick={() => handleRemoveTableRow(rowIdx)}
                              title="Remove row"
                              aria-label={`Remove row ${rowIdx + 1}`}
                              className="rounded p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600 disabled:opacity-30 dark:hover:bg-rose-950/50 dark:hover:text-rose-400"
                            >
                              <LuTrash2 className="h-3.5 w-3.5" />
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 border-t border-slate-200 bg-slate-50/70 px-5 py-3.5 dark:border-slate-700 dark:bg-slate-800/50">
                <Button
                  variant="outline"
                  size="md"
                  onClick={() => setTableModalOpen(false)}
                  className="hover:bg-slate-100"
                >
                  Cancel
                </Button>
                <Button
                  variant="primary"
                  size="md"
                  onClick={handleInsertTable}
                  className="font-semibold"
                >
                  <TableIcon className="h-4 w-4" />
                  Insert Table
                </Button>
              </div>
            </div>
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100">Blog</h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Write and publish daily articles, release stories, and engineering guides ({total} posts).
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="md"
            onClick={() => void fetchPosts()}
            disabled={loading}
            className="px-3.5"
          >
            <LuRefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
            Refresh
          </Button>
          <Button
            variant="primary"
            size="md"
            onClick={openCreate}
            className="font-semibold"
          >
            <LuPlus className="h-4 w-4" />
            New Post
          </Button>
        </div>
      </div>

      {/* Filters */}
      <Card padded={false} className="flex flex-wrap items-center gap-3 p-4">
        <div className="relative min-w-[220px] flex-1">
          <LuSearch className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <Input
            type="text"
            value={search}
            onChange={(e) => {
              setPage(1);
              setSearch(e.target.value);
            }}
            placeholder="Search title, excerpt, author..."
            className="pl-9 pr-3 text-slate-800 dark:text-slate-200"
          />
        </div>

        <Select
          value={statusFilter}
          onChange={(e) => {
            setPage(1);
            setStatusFilter(e.target.value as "" | BlogPostStatus);
          }}
        >
          <option value="">All Status</option>
          <option value="published">Published</option>
          <option value="draft">Draft</option>
        </Select>

        <Input
          type="text"
          value={tagFilter}
          onChange={(e) => {
            setPage(1);
            setTagFilter(e.target.value);
          }}
          placeholder="Filter by tag..."
          className="w-40 text-slate-700 dark:text-slate-300"
        />
      </Card>

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/50 dark:text-rose-300">
          {error}
        </div>
      )}

      {loading ? (
        <div className="flex items-center justify-center py-20">
          <LuLoaderCircle className="h-7 w-7 animate-spin text-primary" />
        </div>
      ) : posts.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 py-16 text-center">
          <LuFileText className="h-10 w-10 text-slate-300" />
          <p className="mt-3 text-sm font-semibold text-slate-700 dark:text-slate-300">No blog posts yet</p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">Create your first daily blog post to share updates.</p>
          <Button
            variant="primary"
            size="md"
            onClick={openCreate}
            className="mt-4 font-semibold"
          >
            <LuPlus className="h-4 w-4" />
            Create First Post
          </Button>
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {posts.map((post) => (
            <Card
              key={post.id}
              padded={false}
              className="flex flex-col overflow-hidden transition hover:border-blue-200"
            >
              {post.cover_image_url ? (
                <img
                  src={resolveMediaUrl(post.cover_image_url)}
                  alt={post.title}
                  className="h-44 w-full border-b border-slate-100 dark:border-slate-800 object-cover"
                />
              ) : (
                <div className="flex h-44 w-full items-center justify-center border-b border-slate-100 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/60 text-slate-300">
                  <LuFileText className="h-10 w-10" />
                </div>
              )}

              <div className="flex flex-1 flex-col p-4">
                <div className="flex items-center justify-between gap-2">
                  <Badge variant={post.status === "published" ? "emerald" : "amber"}>
                    {post.status === "published" ? "Published" : "Draft"}
                  </Badge>
                  <span className="text-xs text-slate-400">
                    {formatDate(post.published_at || post.created_at)}
                  </span>
                </div>

                <h3 className="mt-2.5 line-clamp-2 text-base font-bold text-slate-900 dark:text-slate-100">
                  {post.title}
                </h3>
                {post.excerpt && (
                  <p className="mt-1 line-clamp-2 text-xs text-slate-500 dark:text-slate-400">{post.excerpt}</p>
                )}

                {post.tags && post.tags.length > 0 && (
                  <div className="mt-3 flex flex-wrap gap-1">
                    {post.tags.map((tag) => (
                      <span
                        key={tag}
                        className="rounded-full bg-slate-100 dark:bg-slate-800 px-2 py-0.5 text-micro font-medium text-slate-600 dark:text-slate-400"
                      >
                        #{tag}
                      </span>
                    ))}
                  </div>
                )}

                <div className="mt-auto pt-4 flex items-center justify-between border-t border-slate-100 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400">
                  <span className="inline-flex items-center gap-1 truncate">
                    <LuUser className="h-3.5 w-3.5 text-slate-400" />
                    {post.author_name}
                  </span>

                  <div className="flex items-center gap-1.5">
                    <Button
                      variant="outline"
                      size="xs"
                      onClick={() => void handleTogglePublish(post)}
                      className="px-2 text-micro font-semibold"
                    >
                      {post.status === "published" ? "Unpublish" : "Publish"}
                    </Button>
                    <button
                      type="button"
                      onClick={() => openEdit(post)}
                      className="rounded-md border border-slate-200 p-1.5 text-slate-600 hover:bg-blue-50 hover:text-primary dark:border-slate-700 dark:text-slate-400 dark:hover:bg-blue-500/10"
                      title="Edit"
                      aria-label={`Edit post ${post.title}`}
                    >
                      <LuPenLine className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={deletingId === post.id}
                      onClick={() => void handleDelete(post)}
                      className="rounded-md border border-slate-200 p-1.5 text-slate-600 hover:bg-rose-50 hover:text-rose-600 disabled:opacity-50 dark:border-slate-700 dark:text-slate-400 dark:hover:bg-rose-950/50 dark:hover:text-rose-400"
                      title="Delete"
                      aria-label={`Delete post ${post.title}`}
                    >
                      {deletingId === post.id ? (
                        <LuLoaderCircle className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <LuTrash2 className="h-3.5 w-3.5" />
                      )}
                    </button>
                  </div>
                </div>
              </div>
            </Card>
          ))}
        </div>
      )}

      {totalPages > 1 && (
        <div className="flex items-center justify-between border-t border-slate-200 dark:border-slate-700 pt-4 text-sm text-slate-600 dark:text-slate-400">
          <span>
            Page {page} of {totalPages}
          </span>
          <div className="flex gap-2">
            <Button
              variant="outline"
              size="sm"
              disabled={page <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="font-semibold"
            >
              Previous
            </Button>
            <Button
              variant="outline"
              size="sm"
              disabled={page >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              className="font-semibold"
            >
              Next
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
