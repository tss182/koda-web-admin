import { useCallback, useEffect, useMemo, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import {
  LuArrowLeft,
  LuCheck,
  LuCircleCheck,
  LuCopy,
  LuDownload,
  LuHistory,
  LuLoaderCircle,
  LuPackage,
  LuPencil,
  LuRefreshCw,
  LuSave,
  LuTrash2,
  LuX,
  LuCircleX,
} from "react-icons/lu";
import { Badge, Button, Card, statusVariant, Textarea } from "../components/ui";
import { adminApi, ApiError } from "../lib/api";
import { formatBytes, formatDateTime } from "../lib/format";
import type { ReleaseDetail, ReleasePlatform } from "../types/admin";

function toDateTimeLocalValue(value?: string): string {
  if (!value) return "";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return "";
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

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
  const [releasedAtDraft, setReleasedAtDraft] = useState("");
  const [isEditingReleasedAt, setIsEditingReleasedAt] = useState(false);
  const [releasedAtSaving, setReleasedAtSaving] = useState(false);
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
      setReleasedAtDraft(toDateTimeLocalValue(data.released_at));
      setIsEditingChangelog(false);
      setIsEditingReleasedAt(false);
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
    if (!release) return;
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
      setReleasedAtDraft(toDateTimeLocalValue(updated.released_at));
      setIsEditingChangelog(false);
      setChangelogSuccess("Changelog updated successfully.");
    } catch (err) {
      setChangelogError(err instanceof ApiError ? err.message : "Failed to update changelog");
    } finally {
      setChangelogSaving(false);
    }
  };

  const handleSaveReleasedAt = async () => {
    if (!release) return;
    if (!releasedAtDraft) {
      setChangelogError("Release date cannot be empty.");
      return;
    }
    const parsed = new Date(releasedAtDraft);
    if (Number.isNaN(parsed.getTime())) {
      setChangelogError("Invalid release date.");
      return;
    }

    setReleasedAtSaving(true);
    setChangelogError(null);
    setChangelogSuccess(null);
    try {
      const updated = await adminApi.updateReleaseChangelog(release.id, {
        changelog: release.changelog || `Release v${release.version}`,
        released_at: parsed.toISOString(),
      });
      setRelease(updated);
      setReleasedAtDraft(toDateTimeLocalValue(updated.released_at));
      setIsEditingReleasedAt(false);
      setChangelogSuccess("Release date updated successfully.");
    } catch (err) {
      setChangelogError(err instanceof ApiError ? err.message : "Failed to update release date");
    } finally {
      setReleasedAtSaving(false);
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
          className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800"
        >
          <LuArrowLeft className="h-3.5 w-3.5" />
          Back to Releases
        </Link>

        <div className="flex items-center gap-2">
          {release && (
            <Button
              variant="outline"
              size="sm"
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
              className="gap-1.5 border-rose-200 py-2 text-rose-600 hover:bg-rose-50 dark:border-rose-800/60 dark:text-rose-400 dark:hover:bg-rose-950/50"
            >
              {deleting ? <LuLoaderCircle className="h-3.5 w-3.5 animate-spin" /> : <LuTrash2 className="h-3.5 w-3.5" />}
              Delete Release
            </Button>
          )}
          <Button
            variant="outline"
            size="sm"
            onClick={() => void loadDetail()}
            className="gap-1.5 py-2"
          >
            <LuRefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
            Refresh
          </Button>
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/50 dark:text-rose-300">
          {error}
        </div>
      )}

      {loading ? (
        <Card padded={false} className="flex items-center justify-center p-16">
          <LuLoaderCircle className="h-6 w-6 animate-spin text-primary" />
        </Card>
      ) : !release ? (
        <Card padded={false} className="p-12 text-center text-sm text-slate-500 dark:text-slate-400">
          Release not found.
        </Card>
      ) : (
        <>
          {/* Header summary card */}
          <Card>
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div className="flex items-start gap-3.5">
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-blue-50 text-primary dark:bg-blue-500/15 dark:text-blue-400">
                  <LuPackage className="h-6 w-6" />
                </div>
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h1 className="text-xl font-semibold text-slate-900 dark:text-slate-100">
                      Release v{release.version}
                    </h1>
                    <Badge variant={statusVariant(release.status)}>{release.status}</Badge>
                    {release.is_latest && <Badge variant="indigo">Latest</Badge>}
                  </div>
                  <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">{release.title || "Untitled release"}</p>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4 text-right text-xs sm:flex sm:gap-6">
                <div>
                  <p className="text-slate-400">Total Downloads</p>
                  <p className="mt-0.5 text-base font-semibold text-slate-900 dark:text-slate-100">
                    {totalDownloads.toLocaleString()}
                  </p>
                </div>
                <div>
                  <p className="text-slate-400">Released At</p>
                  {isEditingReleasedAt ? (
                    <div className="mt-1 flex items-center justify-end gap-1.5">
                      <input
                        type="datetime-local"
                        value={releasedAtDraft}
                        onChange={(e) => setReleasedAtDraft(e.target.value)}
                        disabled={releasedAtSaving}
                        className="rounded-md border border-slate-300 bg-white px-2 py-1 text-xs text-slate-900 focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring/25 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                      />
                      <button
                        type="button"
                        disabled={releasedAtSaving}
                        onClick={() => void handleSaveReleasedAt()}
                        className="rounded-md bg-primary p-1.5 text-white hover:bg-blue-700 disabled:opacity-60"
                        title="Save release date"
                        aria-label="Save release date"
                      >
                        {releasedAtSaving ? (
                          <LuLoaderCircle className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <LuCheck className="h-3.5 w-3.5" />
                        )}
                      </button>
                      <button
                        type="button"
                        disabled={releasedAtSaving}
                        onClick={() => {
                          setReleasedAtDraft(toDateTimeLocalValue(release.released_at));
                          setIsEditingReleasedAt(false);
                          setChangelogError(null);
                        }}
                        className="rounded-md border border-slate-200 bg-white p-1.5 text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-400 dark:hover:bg-slate-800"
                        title="Cancel"
                        aria-label="Cancel"
                      >
                        <LuX className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ) : (
                    <div className="mt-0.5 flex items-center justify-end gap-1.5">
                      <p className="font-medium text-slate-700 dark:text-slate-300">
                        {formatDateTime(release.released_at)}
                      </p>
                      <button
                        type="button"
                        onClick={() => {
                          setReleasedAtDraft(toDateTimeLocalValue(release.released_at));
                          setChangelogError(null);
                          setChangelogSuccess(null);
                          setIsEditingReleasedAt(true);
                        }}
                        className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
                        title="Edit release date"
                        aria-label="Edit release date"
                      >
                        <LuPencil className="h-3 w-3" />
                      </button>
                    </div>
                  )}
                </div>
              </div>
            </div>

            <div className="mt-5">
              <div className="mb-2 flex items-center justify-between gap-2">
                <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  Changelog
                </h2>
                {!isEditingChangelog && (
                  <Button
                    variant="outline"
                    size="xs"
                    onClick={() => {
                      setChangelogDraft(release.changelog || "");
                      setChangelogError(null);
                      setChangelogSuccess(null);
                      setIsEditingChangelog(true);
                    }}
                    className="gap-1.5 rounded-lg"
                  >
                    <LuPencil className="h-3 w-3" />
                    Edit
                  </Button>
                )}
              </div>

              {changelogError && (
                <div className="mb-2 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/50 dark:text-rose-300">
                  {changelogError}
                </div>
              )}
              {changelogSuccess && (
                <div className="mb-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-700 dark:border-emerald-900/60 dark:bg-emerald-950/50 dark:text-emerald-300">
                  {changelogSuccess}
                </div>
              )}

              {isEditingChangelog ? (
                <div className="space-y-3">
                  <Textarea
                    rows={10}
                    value={changelogDraft}
                    onChange={(e) => setChangelogDraft(e.target.value)}
                    disabled={changelogSaving}
                    placeholder="Enter release changelog..."
                    className="rounded-xl p-4"
                  />
                  <div className="flex items-center justify-end gap-2">
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={changelogSaving}
                      onClick={() => {
                        setChangelogDraft(release.changelog || "");
                        setChangelogError(null);
                        setIsEditingChangelog(false);
                      }}
                      className="gap-1.5"
                    >
                      <LuX className="h-3.5 w-3.5" />
                      Cancel
                    </Button>
                    <Button
                      variant="primary"
                      size="sm"
                      disabled={changelogSaving}
                      onClick={() => void handleSaveChangelog()}
                      className="gap-1.5 px-3.5"
                    >
                      {changelogSaving ? (
                        <LuLoaderCircle className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <LuSave className="h-3.5 w-3.5" />
                      )}
                      Save Changelog
                    </Button>
                  </div>
                </div>
              ) : (
                <div className="whitespace-pre-wrap rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 p-4 text-sm text-slate-700 dark:text-slate-300">
                  {release.changelog || "No changelog provided."}
                </div>
              )}
            </div>
          </Card>

          <div className="grid gap-6 lg:grid-cols-12">
            {/* Left column: Artifacts */}
            <div className="space-y-4 lg:col-span-7">
              <Card>
                <h2 className="mb-4 text-sm font-semibold text-slate-900 dark:text-slate-100">
                  Platform Artifacts &amp; Checksums
                </h2>
                <div className="space-y-4">
                  {(["windows", "macos", "linux"] as ReleasePlatform[]).map((platform) => {
                    const items = release.platforms?.[platform] || [];
                    if (items.length === 0) return null;
                    return (
                      <div
                        key={platform}
                        className="rounded-xl border border-slate-200 bg-slate-50/50 p-4 dark:border-slate-800 dark:bg-slate-900/40"
                      >
                        <p className="mb-3 text-xs font-semibold uppercase tracking-wider text-slate-700 dark:text-slate-300">
                          {platform}
                        </p>
                        <div className="space-y-2.5">
                          {items.map((d) => (
                            <div
                              key={d.id}
                              className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-3 text-xs"
                            >
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <div className="min-w-0">
                                  <p className="truncate font-medium text-slate-900 dark:text-slate-100">
                                    {d.file_name}
                                  </p>
                                  <p className="mt-0.5 text-slate-500 dark:text-slate-400">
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
                                  className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-1.5 font-medium text-primary hover:bg-blue-50 dark:border-slate-700 dark:bg-slate-900 dark:text-blue-400 dark:hover:bg-blue-500/10"
                                >
                                  <LuDownload className="h-3.5 w-3.5" />
                                  Download
                                </a>
                              </div>
                              {d.checksum_sha256 && (
                                <div className="mt-2 flex items-center justify-between gap-2 rounded bg-slate-50 dark:bg-slate-800/60 px-2.5 py-1.5 font-mono text-micro text-slate-600 dark:text-slate-400">
                                  <span className="truncate">SHA256: {d.checksum_sha256}</span>
                                  <button
                                    type="button"
                                    onClick={() => void copyChecksum(d.id, d.checksum_sha256)}
                                    className="shrink-0 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
                                    title="Copy SHA-256"
                                    aria-label="Copy SHA-256"
                                  >
                                    {copiedId === d.id ? (
                                      <LuCheck className="h-3.5 w-3.5 text-emerald-600" />
                                    ) : (
                                      <LuCopy className="h-3.5 w-3.5" />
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
              </Card>
            </div>

            {/* Right column: Review & History */}
            <div className="space-y-6 lg:col-span-5">
              {release.status !== "pending" && actionSuccess && (
                <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs text-emerald-700 dark:border-emerald-900/60 dark:bg-emerald-950/50 dark:text-emerald-300">
                  {actionSuccess}
                </div>
              )}
              {release.status === "pending" && (
              <Card>
                <h2 className="mb-3 text-sm font-semibold text-slate-900 dark:text-slate-100">Review Action</h2>
                {actionError && (
                  <div className="mb-3 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/50 dark:text-rose-300">
                    {actionError}
                  </div>
                )}
                {actionSuccess && (
                  <div className="mb-3 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-700 dark:border-emerald-900/60 dark:bg-emerald-950/50 dark:text-emerald-300">
                    {actionSuccess}
                  </div>
                )}
                <Textarea
                  rows={3}
                  value={reviewNote}
                  onChange={(e) => setReviewNote(e.target.value)}
                  placeholder="Optional review note or rejection reason..."
                  className="mb-3 px-3"
                />
                <label className="mb-4 flex items-center gap-2 text-xs font-medium text-slate-700 dark:text-slate-300">
                  <input
                    type="checkbox"
                    checked={markLatest}
                    onChange={(e) => setMarkLatest(e.target.checked)}
                    className="rounded border-slate-300 text-primary dark:border-slate-600 dark:bg-slate-800"
                  />
                  Set as latest release when approving
                </label>
                <div className="flex items-center gap-2">
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={actionLoading}
                    onClick={() => void handleReview("reject")}
                    className="flex-1 gap-1.5 border-rose-200 px-3.5 py-2 text-rose-700 hover:bg-rose-50 dark:border-rose-800/60 dark:text-rose-400 dark:hover:bg-rose-950/50"
                  >
                    <LuCircleX className="h-4 w-4" />
                    Reject
                  </Button>
                  <Button
                    variant="primary"
                    size="sm"
                    disabled={actionLoading}
                    onClick={() => void handleReview("approve")}
                    className="flex-1 gap-1.5 bg-emerald-600 px-3.5 py-2 hover:bg-emerald-700"
                  >
                    <LuCircleCheck className="h-4 w-4" />
                    Approve
                  </Button>
                </div>
              </Card>
              )}

              <Card>
                <div className="mb-4 flex items-center gap-2">
                  <LuHistory className="h-4 w-4 text-slate-400" />
                  <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">Review History</h2>
                </div>
                {!release.histories || release.histories.length === 0 ? (
                  <p className="text-xs text-slate-500 dark:text-slate-400">No review history recorded yet.</p>
                ) : (
                  <div className="space-y-3">
                    {release.histories.map((h) => (
                      <div
                        key={h.id}
                        className="rounded-lg border border-slate-200 bg-slate-50/60 px-3.5 py-2.5 text-xs dark:border-slate-700 dark:bg-slate-800/50"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-semibold capitalize text-slate-900 dark:text-slate-100">
                            {h.action} ({h.from_status || "new"} → {h.to_status})
                          </span>
                          <span className="text-slate-400">{formatDateTime(h.created_at)}</span>
                        </div>
                        <p className="mt-1 text-slate-600 dark:text-slate-400">
                          By {h.actor_name || h.actor_email || "System"}
                        </p>
                        {h.note && (
                          <p className="mt-1 rounded bg-white dark:bg-slate-900 px-2.5 py-1.5 text-slate-700 dark:text-slate-300">
                            &ldquo;{h.note}&rdquo;
                          </p>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </Card>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
