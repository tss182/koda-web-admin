import { useEffect, useState, type FormEvent } from "react";
import { useLocation, useSearchParams } from "react-router-dom";
import { LuGlobe, LuKeyRound, LuLanguages, LuLoaderCircle, LuSave, LuUserCheck } from "react-icons/lu";
import { Button, Card, Input, Select } from "../components/ui";
import { useAuth } from "../context/AuthContext";
import { useI18n, type Language } from "../context/I18nContext";
import { adminApi, ApiError } from "../lib/api";
import {
  formatDateTime,
  getAdminTimezone,
  setAdminTimezone,
  TIMEZONE_OPTIONS,
} from "../lib/format";

type SettingsTab = "profile" | "security" | "preferences";

export function ProfilePage() {
  const { admin, setAdmin } = useAuth();
  const { lang, setLang, t } = useI18n();
  const location = useLocation();
  const [searchParams, setSearchParams] = useSearchParams();

  const resolveInitialTab = (): SettingsTab => {
    const tabParam = searchParams.get("tab");
    if (tabParam === "security" || tabParam === "preferences" || tabParam === "profile") {
      return tabParam;
    }
    if (location.hash === "#password") return "security";
    return "profile";
  };

  const [activeTab, setActiveTabState] = useState<SettingsTab>(resolveInitialTab);

  const setActiveTab = (next: SettingsTab) => {
    setActiveTabState(next);
    const params = new URLSearchParams(searchParams);
    if (next === "profile") params.delete("tab");
    else params.set("tab", next);
    setSearchParams(params, { replace: true });
  };

  useEffect(() => {
    if (location.hash === "#password") {
      setActiveTabState("security");
    }
  }, [location.hash]);

  const [name, setName] = useState(admin?.name ?? "");
  const [email, setEmail] = useState(admin?.email ?? "");
  const [profileSaving, setProfileSaving] = useState(false);
  const [profileError, setProfileError] = useState<string | null>(null);
  const [profileSuccess, setProfileSuccess] = useState<string | null>(null);

  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [pwSaving, setPwSaving] = useState(false);
  const [pwError, setPwError] = useState<string | null>(null);
  const [pwSuccess, setPwSuccess] = useState<string | null>(null);

  const [timezone, setTimezone] = useState(() => getAdminTimezone());
  const [tzSuccess, setTzSuccess] = useState<string | null>(null);

  const [selectedLang, setSelectedLang] = useState<Language>(lang);
  const [langSuccess, setLangSuccess] = useState<string | null>(null);

  const handleProfileSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setProfileError(null);
    setProfileSuccess(null);
    setProfileSaving(true);
    try {
      const updated = await adminApi.updateMe({
        name: name.trim(),
        email: email.trim(),
      });
      setAdmin(updated);
      setProfileSuccess(t("settings.profileSaved"));
    } catch (err) {
      setProfileError(err instanceof ApiError ? err.message : "Failed to update profile");
    } finally {
      setProfileSaving(false);
    }
  };

  const handlePasswordSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setPwError(null);
    setPwSuccess(null);

    if (newPassword.length < 6) {
      setPwError(t("settings.passwordMinError"));
      return;
    }
    if (newPassword !== confirmPassword) {
      setPwError(t("settings.passwordMismatch"));
      return;
    }

    setPwSaving(true);
    try {
      await adminApi.changePassword(currentPassword, newPassword);
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      setPwSuccess(t("settings.passwordSaved"));
    } catch (err) {
      setPwError(err instanceof ApiError ? err.message : "Failed to change password");
    } finally {
      setPwSaving(false);
    }
  };

  const handleTimezoneSubmit = (e: FormEvent) => {
    e.preventDefault();
    setAdminTimezone(timezone);
    setTzSuccess(t("settings.timezoneSaved", { tz: timezone }));
  };

  const handleLanguageSubmit = (e: FormEvent) => {
    e.preventDefault();
    setLang(selectedLang);
    setLangSuccess(t("settings.languageSaved"));
  };

  const tabs: Array<{ key: SettingsTab; label: string; icon: typeof LuUserCheck }> = [
    { key: "profile", label: "Profile", icon: LuUserCheck },
    { key: "security", label: "Security", icon: LuKeyRound },
    { key: "preferences", label: "Preferences", icon: LuGlobe },
  ];

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-semibold text-slate-900 dark:text-slate-100">{t("settings.title")}</h1>
        <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">{t("settings.subtitle")}</p>
      </div>

      {/* Tabs */}
      <div className="flex gap-1 border-b border-slate-200 dark:border-slate-800">
        {tabs.map(({ key, label, icon: Icon }) => {
          const isActive = activeTab === key;
          return (
            <button
              key={key}
              type="button"
              onClick={() => setActiveTab(key)}
              className={`-mb-px inline-flex items-center gap-2 border-b-2 px-4 py-2.5 text-sm font-medium transition ${
                isActive
                  ? "border-primary text-primary dark:text-blue-400"
                  : "border-transparent text-slate-500 hover:border-slate-300 hover:text-slate-700 dark:text-slate-400 dark:hover:border-slate-700 dark:hover:text-slate-200"
              }`}
            >
              <Icon className="h-4 w-4" />
              {label}
            </button>
          );
        })}
      </div>

      {activeTab === "profile" && (
        <Card>
          <div className="mb-5 flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-blue-50 text-primary dark:bg-blue-500/15 dark:text-blue-400">
              <LuUserCheck className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">{t("settings.profileTitle")}</h2>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                Role: {admin?.role || "admin"} · Last login:{" "}
                {formatDateTime(admin?.last_login_at, timezone)}
              </p>
            </div>
          </div>

          {profileError && (
            <div className="mb-4 rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/50 dark:text-rose-300">
              {profileError}
            </div>
          )}
          {profileSuccess && (
            <div className="mb-4 rounded-lg border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-sm text-emerald-700 dark:border-emerald-900/60 dark:bg-emerald-950/50 dark:text-emerald-300">
              {profileSuccess}
            </div>
          )}

          <form onSubmit={handleProfileSubmit} className="space-y-4">
            <div>
              <label htmlFor="admin-name" className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-300">
                {t("settings.name")}
              </label>
              <Input
                id="admin-name"
                type="text"
                required
                minLength={2}
                value={name}
                onChange={(e) => setName(e.target.value)}
              />
            </div>

            <div>
              <label htmlFor="admin-email" className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-300">
                {t("settings.email")}
              </label>
              <Input
                id="admin-email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            </div>

            <Button
              type="submit"
              variant="outline"
              disabled={profileSaving}
              className="border-primary text-primary hover:bg-blue-50 dark:hover:bg-blue-500/10"
            >
              {profileSaving ? (
                <LuLoaderCircle className="h-4 w-4 animate-spin" />
              ) : (
                <LuSave className="h-4 w-4" />
              )}
              {t("settings.saveProfile")}
            </Button>
          </form>
        </Card>
      )}

      {activeTab === "security" && (
        <Card id="password">
          <div className="mb-5 flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-amber-50 text-amber-600 dark:bg-amber-500/15 dark:text-amber-400">
              <LuKeyRound className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">{t("settings.passwordTitle")}</h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">{t("settings.passwordHint")}</p>
            </div>
          </div>

          {pwError && (
            <div className="mb-4 rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/50 dark:text-rose-300">
              {pwError}
            </div>
          )}
          {pwSuccess && (
            <div className="mb-4 rounded-lg border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-sm text-emerald-700 dark:border-emerald-900/60 dark:bg-emerald-950/50 dark:text-emerald-300">
              {pwSuccess}
            </div>
          )}

          <form onSubmit={handlePasswordSubmit} className="space-y-4">
            <div>
              <label
                htmlFor="current-password"
                className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-300"
              >
                {t("settings.currentPassword")}
              </label>
              <Input
                id="current-password"
                type="password"
                required
                autoComplete="current-password"
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
              />
            </div>

            <div>
              <label
                htmlFor="new-password"
                className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-300"
              >
                {t("settings.newPassword")}
              </label>
              <Input
                id="new-password"
                type="password"
                required
                minLength={6}
                autoComplete="new-password"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
              />
            </div>

            <div>
              <label
                htmlFor="confirm-password"
                className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-300"
              >
                {t("settings.confirmPassword")}
              </label>
              <Input
                id="confirm-password"
                type="password"
                required
                minLength={6}
                autoComplete="new-password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
              />
            </div>

            <Button
              type="submit"
              variant="outline"
              disabled={pwSaving}
              className="border-primary text-primary hover:bg-blue-50 dark:hover:bg-blue-500/10"
            >
              {pwSaving ? (
                <LuLoaderCircle className="h-4 w-4 animate-spin" />
              ) : (
                <LuKeyRound className="h-4 w-4" />
              )}
              {t("settings.updatePassword")}
            </Button>
          </form>
        </Card>
      )}

      {activeTab === "preferences" && (
        <div className="grid gap-6 lg:grid-cols-2">
          {/* Display Language Card */}
          <Card>
            <div className="mb-5 flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-blue-50 text-primary dark:bg-blue-500/15 dark:text-blue-400">
                <LuLanguages className="h-5 w-5" />
              </div>
              <div>
                <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">{t("settings.languageTitle")}</h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">{t("settings.languageDesc")}</p>
              </div>
            </div>

            {langSuccess && (
              <div className="mb-4 rounded-lg border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-sm text-emerald-700 dark:border-emerald-900/60 dark:bg-emerald-950/50 dark:text-emerald-300">
                {langSuccess}
              </div>
            )}

            <form onSubmit={handleLanguageSubmit} className="space-y-4">
              <div>
                <label
                  htmlFor="admin-language"
                  className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-300"
                >
                  {t("settings.languageLabel")}
                </label>
                <Select
                  id="admin-language"
                  value={selectedLang}
                  onChange={(e) => {
                    setSelectedLang(e.target.value as Language);
                    setLangSuccess(null);
                  }}
                  className="w-full border-slate-300 px-3.5 text-slate-900 dark:border-slate-700 dark:text-slate-100"
                >
                  <option value="en">English (Default)</option>
                  <option value="id">Bahasa Indonesia</option>
                </Select>
              </div>

              <Button
                type="submit"
                variant="outline"
                className="border-primary text-primary hover:bg-blue-50 dark:hover:bg-blue-500/10"
              >
                <LuSave className="h-4 w-4" />
                {t("settings.saveLanguage")}
              </Button>
            </form>
          </Card>

          {/* Display Timezone Card */}
          <Card>
            <div className="mb-5 flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-blue-50 text-primary dark:bg-blue-500/15 dark:text-blue-400">
                <LuGlobe className="h-5 w-5" />
              </div>
              <div>
                <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">{t("settings.timezoneTitle")}</h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">{t("settings.timezoneDesc")}</p>
              </div>
            </div>

            {tzSuccess && (
              <div className="mb-4 rounded-lg border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-sm text-emerald-700 dark:border-emerald-900/60 dark:bg-emerald-950/50 dark:text-emerald-300">
                {tzSuccess}
              </div>
            )}

            <form onSubmit={handleTimezoneSubmit} className="space-y-4">
              <div>
                <label
                  htmlFor="admin-timezone"
                  className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-300"
                >
                  {t("settings.timezoneLabel")}
                </label>
                <Select
                  id="admin-timezone"
                  value={timezone}
                  onChange={(e) => {
                    setTimezone(e.target.value);
                    setTzSuccess(null);
                  }}
                  className="w-full border-slate-300 px-3.5 text-slate-900 dark:border-slate-700 dark:text-slate-100"
                >
                  {TIMEZONE_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </Select>
                <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400">
                  Preview: {formatDateTime(new Date().toISOString(), timezone)}
                </p>
              </div>

              <Button
                type="submit"
                variant="outline"
                className="border-primary text-primary hover:bg-blue-50 dark:hover:bg-blue-500/10"
              >
                <LuSave className="h-4 w-4" />
                {t("settings.saveTimezone")}
              </Button>
            </form>
          </Card>
        </div>
      )}
    </div>
  );
}

