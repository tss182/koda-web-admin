import { useEffect, useState, type FormEvent } from "react";
import { useLocation } from "react-router-dom";
import { Globe, KeyRound, Languages, Loader2, Save, UserCheck } from "lucide-react";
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

export function ProfilePage() {
  const { admin, setAdmin } = useAuth();
  const { lang, setLang, t } = useI18n();
  const location = useLocation();

  useEffect(() => {
    if (location.hash === "#password") {
      document.getElementById("password")?.scrollIntoView({ behavior: "smooth" });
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

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold text-slate-900 dark:text-slate-100">{t("settings.title")}</h1>
        <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">{t("settings.subtitle")}</p>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        {/* Admin Profile Card */}
        <Card>
          <div className="mb-5 flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-blue-50 text-primary">
              <UserCheck className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">{t("settings.profileTitle")}</h2>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              Role: {admin?.role || "admin"} · Last login:{" "}
              {formatDateTime(admin?.last_login_at, timezone)}
            </p>
            </div>
          </div>

          {profileError && (
            <div className="mb-4 rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm text-rose-700">
              {profileError}
            </div>
          )}
          {profileSuccess && (
            <div className="mb-4 rounded-lg border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-sm text-emerald-700">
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
              className="border-primary text-primary hover:bg-blue-50"
            >
              {profileSaving ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Save className="h-4 w-4" />
              )}
              {t("settings.saveProfile")}
            </Button>
          </form>
        </Card>

        {/* Change Password Card */}
        <Card id="password">
          <div className="mb-5 flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-amber-50 text-amber-600">
              <KeyRound className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">{t("settings.passwordTitle")}</h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">{t("settings.passwordHint")}</p>
            </div>
          </div>

          {pwError && (
            <div className="mb-4 rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm text-rose-700">
              {pwError}
            </div>
          )}
          {pwSuccess && (
            <div className="mb-4 rounded-lg border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-sm text-emerald-700">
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
              className="border-primary text-primary hover:bg-blue-50"
            >
              {pwSaving ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <KeyRound className="h-4 w-4" />
              )}
              {t("settings.updatePassword")}
            </Button>
          </form>
        </Card>

        {/* Display Language Card */}
        <Card>
          <div className="mb-5 flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-blue-50 text-primary">
              <Languages className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">{t("settings.languageTitle")}</h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">{t("settings.languageDesc")}</p>
            </div>
          </div>

          {langSuccess && (
            <div className="mb-4 rounded-lg border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-sm text-emerald-700">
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
                className="w-full border-slate-300 px-3.5 text-slate-900 dark:text-slate-100"
              >
                <option value="en">English (Default)</option>
                <option value="id">Bahasa Indonesia</option>
              </Select>
            </div>

            <Button
              type="submit"
              variant="outline"
              className="border-primary text-primary hover:bg-blue-50"
            >
              <Save className="h-4 w-4" />
              {t("settings.saveLanguage")}
            </Button>
          </form>
        </Card>

        {/* Display Timezone Card */}
        <Card>
          <div className="mb-5 flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-blue-50 text-primary">
              <Globe className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">{t("settings.timezoneTitle")}</h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">{t("settings.timezoneDesc")}</p>
            </div>
          </div>

          {tzSuccess && (
            <div className="mb-4 rounded-lg border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-sm text-emerald-700">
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
                className="w-full border-slate-300 px-3.5 text-slate-900 dark:text-slate-100"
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
              className="border-primary text-primary hover:bg-blue-50"
            >
              <Save className="h-4 w-4" />
              {t("settings.saveTimezone")}
            </Button>
          </form>
        </Card>
      </div>
    </div>
  );
}

