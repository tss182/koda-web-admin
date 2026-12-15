import { useCallback, useEffect, useMemo, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import {
  ArrowLeft,
  Check,
  CheckCircle2,
  Copy,
  Download,
  History,
  Loader2,
  Package,
  Pencil,
  RefreshCw,
  Save,
  Trash2,
  X,
  XCircle,
} from "lucide-react";
import { Badge, statusVariant } from "../components/ui/Badge";
import { adminApi, ApiError } from "../lib/api";
import { formatBytes, formatDateTime } from "../lib/format";
import type { ReleaseDetail, ReleasePlatform } from "../types/admin";

export function ReleaseDetailPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const [release, setRelease] = useState<ReleaseDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [reviewNote, setReviewNote] = useState("");
  const [markLatest, setMarkLatest] = useState(true);
  const [actionLoading, setActionLoading] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [actionSuccess, setActionSuccess] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const [isEditingChangelog, setIsEditingChangelog] = useState(false);
  const [changelogDraft, setChangelogDraft] = useState("");
  const [changelogSaving, setChangelogSaving] = useState(false);
  const [changelogError, setChangelogError] = useState<string | null>(null);
  const [changelogSuccess, setChangelogSuccess] = useState<string | null>(null);

  const loadDetail = useCallback(async () => {
    if (!id) return;
    setLoading(true);
    setError(null);
    try {
      const data = await adminApi.getReleaseDetail(id);
      setRelease(data);
      setChangelogDraft(data.changelog || "");
      setIsEditingChangelog(false);
      setChangelogError(null);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Failed to load release detail");
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    void loadDetail();
  }, [loadDetail]);

  const totalDownloads = useMemo(() => {
    if (!release?.platforms) return 0;
    return Object.values(release.platforms).reduce(
      (sum, items) => sum + (items?.reduce((s, d) => s + d.download_count, 0) ?? 0),
      0,
    );
  }, [release]);

  const handleReview = async (action: "approve" | "reject") => {
    if (!release) return;
    setActionLoading(true);
    setActionError(null);
    setActionSuccess(null);
    try {
      const updated =
        action === "approve"
          ? await adminApi.approveRelease(release.id, {
              note: reviewNote.trim() || undefined,
              is_latest: markLatest,
            })
          : await adminApi.rejectRelease(release.id, {
              note: reviewNote.trim() || undefined,
            });
      setRelease(updated);
      setChangelogDraft(updated.changelog || "");
      if (updated.status !== "pending") {
        setIsEditingChangelog(false);
      }
      setReviewNote("");
      setActionSuccess(
        action === "approve" ? "Release approved successfully." : "Release rejected.",
      );
    } catch (err) {
      setActionError(err instanceof ApiError ? err.message : `Failed to ${action} release`);
    } finally {
      setActionLoading(false);
    }
  };

  const handleSaveChangelog = async () => {
    if (!release || release.status !== "pending") return;
    const trimmed = changelogDraft.trim();
    if (!trimmed) {
      setChangelogError("Changelog cannot be empty.");
      return;
    }

    setChangelogSaving(true);
    setChangelogError(null);
    setChangelogSuccess(null);
    try {
      const updated = await adminApi.updateReleaseChangelog(release.id, {
        changelog: changelogDraft,
      });
      setRelease(updated);
      setChangelogDraft(updated.changelog || "");
      setIsEditingChangelog(false);
      setChangelogSuccess("Changelog updated successfully.");
    } catch (err) {
      setChangelogError(err instanceof ApiError ? err.message : "Failed to update changelog");
    } finally {
      setChangelogSaving(false);
    }
  };

  const copyChecksum = async (downloadId: string, checksum: string) => {
    try {
      await navigator.clipboard.writeText(checksum);
      setCopiedId(downloadId);
      setTimeout(() => setCopiedId((curr) => (curr === downloadId ? null : curr)), 1800);
    } catch {
      // Ignore clipboard failure
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          to="/releases"
          className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Back to Releases
        </Link>

        <div className="flex items-center gap-2">
          {release && (
            <button
              type="button"
              disabled={deleting}
              onClick={async () => {
                const ok = window.confirm(
                  `Hapus release v${release.version}? File installer di R2/S3 juga akan ikut dihapus permanen.`,
                );
                if (!ok) return;
                setDeleting(true);
                setError(null);
                try {
                  await adminApi.deleteRelease(release.id);
                  navigate("/releases", { replace: true });
                } catch (err) {
                  setError(err instanceof ApiError ? err.message : "Failed to delete release");
                  setDeleting(false);
                }
              }}
              className="inline-flex items-center gap-1.5 rounded-lg border border-rose-200 bg-white px-3 py-2 text-xs font-medium text-rose-600 hover:bg-rose-50 disabled:opacity-50"
            >
              {deleting ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Trash2 className="h-3.5 w-3.5" />}
              Delete Release
            </button>
          )}
          <button
            type="button"
            onClick={() => void loadDetail()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
            Refresh
          </button>
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          {error}
        </div>
      )}

      {loading ? (
        <div className="flex items-center justify-center rounded-xl border border-slate-200 bg-white p-16">
          <Loader2 className="h-6 w-6 animate-spin text-blue-600" />
        </div>
      ) : !release ? (
        <div className="rounded-xl border border-slate-200 bg-white p-12 text-center text-sm text-slate-500">
          Release not found.
        </div>
      ) : (
        <>
          {/* Header summary card */}
          <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-xs">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div className="flex items-start gap-3.5">
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-blue-50 text-blue-600">
                  <Package className="h-6 w-6" />
                </div>
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h1 className="text-xl font-semibold text-slate-900">
                      Release v{release.version}
                    </h1>
                    <Badge variant={statusVariant(release.status)}>{release.status}</Badge>
                    {release.is_latest && <Badge variant="indigo">Latest</Badge>}
                  </div>
                  <p className="mt-1 text-sm text-slate-600">{release.title || "Untitled release"}</p>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4 text-right text-xs sm:flex sm:gap-6">
                <div>
                  <p className="text-slate-400">Total Downloads</p>
                  <p className="mt-0.5 text-base font-semibold text-slate-900">
                    {totalDownloads.toLocaleString()}
                  </p>
                </div>
                <div>
                  <p className="text-slate-400">Released At</p>
                  <p className="mt-0.5 font-medium text-slate-700">
                    {formatDateTime(release.released_at)}
                  </p>
                </div>
              </div>
            </div>

            <div className="mt-5">
              <div className="mb-2 flex items-center justify-between gap-2">
                <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                  Changelog
                </h2>
                {release.status === "pending" && !isEditingChangelog && (
                  <button
                    type="button"
                    onClick={() => {
                      setChangelogDraft(release.changelog || "");
                      setChangelogError(null);
                      setChangelogSuccess(null);
                      setIsEditingChangelog(true);
                    }}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
                  >
                    <Pencil className="h-3 w-3" />
                    Edit
                  </button>
                )}
              </div>

              {changelogError && (
                <div className="mb-2 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
                  {changelogError}
                </div>
              )}
              {changelogSuccess && (
                <div className="mb-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-700">
                  {changelogSuccess}
                </div>
              )}

              {release.status === "pending" && isEditingChangelog ? (
                <div className="space-y-3">
                  <textarea
                    rows={10}
                    value={changelogDraft}
                    onChange={(e) => setChangelogDraft(e.target.value)}
                    disabled={changelogSaving}
                    placeholder="Enter release changelog..."
                    className="w-full rounded-xl border border-slate-300 bg-white p-4 text-sm text-slate-900 outline-none focus:border-blue-500 disabled:bg-slate-50"
                  />
                  <div className="flex items-center justify-end gap-2">
                    <button
                      type="button"
                      disabled={changelogSaving}
                      onClick={() => {
                        setChangelogDraft(release.changelog || "");
                        setChangelogError(null);
                        setIsEditingChangelog(false);
                      }}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                    >
                      <X className="h-3.5 w-3.5" />
                      Cancel
                    </button>
                    <button
                      type="button"
                      disabled={changelogSaving}
                      onClick={() => void handleSaveChangelog()}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-blue-700 disabled:opacity-50"
                    >
                      {changelogSaving ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Save className="h-3.5 w-3.5" />
                      )}
                      Save Changelog
                    </button>
                  </div>
                </div>
              ) : (
                <div className="whitespace-pre-wrap rounded-xl border border-slate-200 bg-slate-50 p-4 text-sm text-slate-700">
                  {release.changelog || "No changelog provided."}
                </div>
              )}
            </div>
          </div>

          <div className="grid gap-6 lg:grid-cols-12">
            {/* Left column: Artifacts */}
            <div className="space-y-4 lg:col-span-7">
              <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-xs">
                <h2 className="mb-4 text-sm font-semibold text-slate-900">
                  Platform Artifacts &amp; Checksums
                </h2>
                <div className="space-y-4">
                  {(["windows", "macos", "linux"] as ReleasePlatform[]).map((platform) => {
                    const items = release.platforms?.[platform] || [];
                    if (items.length === 0) return null;
                    return (
                      <div
                        key={platform}
                        className="rounded-xl border border-slate-200 bg-slate-50/50 p-4"
                      >
                        <p className="mb-3 text-xs font-semibold uppercase tracking-wider text-slate-700">
                          {platform}
                        </p>
                        <div className="space-y-2.5">
                          {items.map((d) => (
                            <div
                              key={d.id}
                              className="rounded-lg border border-slate-200 bg-white p-3 text-xs"
                            >
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <div className="min-w-0">
                                  <p className="truncate font-medium text-slate-900">
                                    {d.file_name}
                                  </p>
                                  <p className="mt-0.5 text-slate-500">
                                    {d.arch} · {d.package_type} · {formatBytes(d.file_size_bytes)} ·{" "}
                                    {d.download_count.toLocaleString()} downloads
                                  </p>
                                </div>
                                <a
                                  href={(() => {
                                    try {
                                      const parsed = new URL(d.download_url);
                                      return parsed.protocol === "https:" || parsed.protocol === "http:"
                                        ? parsed.toString()
                                        : "#";
                                    } catch {
                                      return "#";
                                    }
                                  })()}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-1.5 font-medium text-blue-600 hover:bg-blue-50"
                                >
                                  <Download className="h-3.5 w-3.5" />
                                  Download
                                </a>
                              </div>
                              {d.checksum_sha256 && (
                                <div className="mt-2 flex items-center justify-between gap-2 rounded bg-slate-50 px-2.5 py-1.5 font-mono text-[11px] text-slate-600">
                                  <span className="truncate">SHA256: {d.checksum_sha256}</span>
                                  <button
                                    type="button"
                                    onClick={() => void copyChecksum(d.id, d.checksum_sha256)}
                                    className="shrink-0 text-slate-400 hover:text-slate-700"
                                    title="Copy SHA-256"
                                  >
                                    {copiedId === d.id ? (
                                      <Check className="h-3.5 w-3.5 text-emerald-600" />
                                    ) : (
                                      <Copy className="h-3.5 w-3.5" />
                                    )}
                                  </button>
                                </div>
                              )}
                            </div>
                          ))}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Right column: Review & History */}
            <div className="space-y-6 lg:col-span-5">
              {release.status !== "pending" && actionSuccess && (
                <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs text-emerald-700">
                  {actionSuccess}
                </div>
              )}
              {release.status === "pending" && (
              <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-xs">
                <h2 className="mb-3 text-sm font-semibold text-slate-900">Review Action</h2>
                {actionError && (
                  <div className="mb-3 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
                    {actionError}
                  </div>
                )}
                {actionSuccess && (
                  <div className="mb-3 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-700">
                    {actionSuccess}
                  </div>
                )}
                <textarea
                  rows={3}
                  value={reviewNote}
                  onChange={(e) => setReviewNote(e.target.value)}
                  placeholder="Optional review note or rejection reason..."
                  className="mb-3 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-blue-500"
                />
                <label className="mb-4 flex items-center gap-2 text-xs font-medium text-slate-700">
                  <input
                    type="checkbox"
                    checked={markLatest}
                    onChange={(e) => setMarkLatest(e.target.checked)}
                    className="rounded border-slate-300 text-blue-600"
                  />
                  Set as latest release when approving
                </label>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={actionLoading}
                    onClick={() => void handleReview("reject")}
                    className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg border border-rose-200 bg-white px-3.5 py-2 text-xs font-medium text-rose-700 hover:bg-rose-50 disabled:opacity-50"
                  >
                    <XCircle className="h-4 w-4" />
                    Reject
                  </button>
                  <button
                    type="button"
                    disabled={actionLoading}
                    onClick={() => void handleReview("approve")}
                    className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 py-2 text-xs font-medium text-white hover:bg-emerald-700 disabled:opacity-50"
                  >
                    <CheckCircle2 className="h-4 w-4" />
                    Approve
                  </button>
                </div>
              </div>
              )}

              <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-xs">
                <div className="mb-4 flex items-center gap-2">
                  <History className="h-4 w-4 text-slate-400" />
                  <h2 className="text-sm font-semibold text-slate-900">Review History</h2>
                </div>
                {!release.histories || release.histories.length === 0 ? (
                  <p className="text-xs text-slate-500">No review history recorded yet.</p>
                ) : (
                  <div className="space-y-3">
                    {release.histories.map((h) => (
                      <div
                        key={h.id}
                        className="rounded-lg border border-slate-200 bg-slate-50/60 px-3.5 py-2.5 text-xs"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-semibold capitalize text-slate-900">
                            {h.action} ({h.from_status || "new"} → {h.to_status})
                          </span>
                          <span className="text-slate-400">{formatDateTime(h.created_at)}</span>
                        </div>
                        <p className="mt-1 text-slate-600">
                          By {h.actor_name || h.actor_email || "System"}
                        </p>
                        {h.note && (
                          <p className="mt-1 rounded bg-white px-2.5 py-1.5 text-slate-700">
                            &ldquo;{h.note}&rdquo;
                          </p>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
