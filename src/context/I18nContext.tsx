import {
  createContext,
  useCallback,
  useContext,
  useState,
  type ReactNode,
} from "react";

export type Language = "en" | "id";

const LANG_STORAGE_KEY = "koda_admin_lang";

const TRANSLATIONS = {
  en: {
    // Navigation & Layout
    "nav.dashboard": "Dashboard",
    "nav.users": "Users",
    "nav.plans": "Plans",
    "nav.payments": "Payments",
    "nav.vouchers": "Vouchers",
    "nav.feedback": "Feedback",
    "nav.releases": "Releases",
    "nav.settings": "Settings",
    "nav.utils": "Utils",
    "nav.minimizeSidebar": "Minimize sidebar",
    "nav.expandSidebar": "Expand sidebar",
    "nav.updateProfile": "Update Profile",
    "nav.changePassword": "Change Password",
    "nav.signOut": "Sign out",

    // Common
    "common.refresh": "Refresh",
    "common.search": "Search",
    "common.all": "All",
    "common.pending": "Pending",
    "common.done": "Done",
    "common.approved": "Approved",
    "common.rejected": "Rejected",
    "common.previous": "Previous",
    "common.next": "Next",
    "common.pageOf": "Page {page} of {total}",
    "common.details": "Details",
    "common.save": "Save",
    "common.copy": "Copy",
    "common.copied": "Copied",

    // Dashboard
    "dashboard.title": "Dashboard",
    "dashboard.subtitle": "Overview of users, workspaces, upgrades, renewals, and revenue.",
    "dashboard.totalUsers": "Total Users",
    "dashboard.proUsers": "Pro Users",
    "dashboard.freeUsers": "Free Users",
    "dashboard.totalWorkspaces": "Total Workspaces",
    "dashboard.rangeRevenue": "Range Revenue",
    "dashboard.registrations": "Registrations",
    "dashboard.registrationsSub": "Daily new user sign-ups",
    "dashboard.upgrades": "Pro Upgrades",
    "dashboard.upgradesSub": "Daily new subscriptions",
    "dashboard.renewals": "Renewals",
    "dashboard.renewalsSub": "Daily subscription renewals",
    "dashboard.noData": "No data in selected range",

    // Users
    "users.title": "Users",
    "users.subtitle": "Manage registered users, subscription plans, and invoices ({total} total).",
    "users.searchPlaceholder": "Search name or email...",
    "users.allPlans": "All plans",
    "users.allStatuses": "All statuses",
    "users.colUser": "User",
    "users.colVerified": "Verified",
    "users.colPlan": "Plan",
    "users.colStatus": "Status",
    "users.colSubEnds": "Sub Ends",
    "users.colJoined": "Joined",
    "users.colAction": "Action",
    "users.empty": "No users found.",
    "users.workspacesJoined": "Workspaces Joined",
    "users.subEnd": "Subscription End",
    "users.upgradeToPro": "Upgrade Free to Pro",
    "users.extendPro": "Extend Pro",
    "users.manualInvoiceHint": "Invoice Rp 0 (Manual Admin)",
    "users.daysUnit": "days",
    "users.notePlaceholder": "Manual admin note (e.g. 7-day Pro trial / bonus)",
    "users.activatePro": "Activate Pro",
    "users.extendProBtn": "Extend Pro",
    "users.proNoteRequired": "Note is required.",
    "users.proDaysMin": "Duration must be at least 1 day.",
    "users.proSuccess": "Pro added for {days} days (Rp 0 invoice recorded).",
    "users.proFailed": "Failed to update Pro plan",
    "users.invoices": "Invoices",
    "users.noInvoices": "No invoices.",
    "users.invType": "Type",
    "users.invAmount": "Amount",
    "users.invMethodNote": "Method / Note",
    "users.invStatus": "Status",
    "users.invDate": "Date",

    // Payments
    "payments.title": "Payment Methods",
    "payments.subtitle": "Enable or disable Duitku payment channels available during checkout.",
    "payments.saveActive": "Save Active ({count})",
    "payments.saved": "Active payment methods updated.",
    "payments.empty": "No payment methods returned",

    // Feedback
    "feedback.title": "Feedback",
    "feedback.subtitle": "Respond to user bug reports and feature feedback ({total} total).",
    "feedback.searchPlaceholder": "Search subject, user...",
    "feedback.empty": "No feedback found.",
    "feedback.selectPrompt": "Select a feedback thread",
    "feedback.selectHint": "Choose an item from the list to view system info and reply.",
    "feedback.markDone": "Mark Done",
    "feedback.reopen": "Reopen",
    "feedback.replyPlaceholder": "Write your reply to the user...",
    "feedback.markDoneOnReply": "Mark as done after sending",
    "feedback.sendReply": "Send Reply",

    // Releases
    "releases.title": "Releases",
    "releases.subtitle": "Review, approve, or reject desktop application releases.",
    "releases.empty": "No releases found.",
    "releases.detail": "Detail",

    // Settings / Profile
    "settings.title": "Account & Settings",
    "settings.subtitle": "Update your administrator profile, password, language, and display timezone.",
    "settings.profileTitle": "Admin Profile",
    "settings.name": "Name",
    "settings.email": "Email",
    "settings.saveProfile": "Save Profile",
    "settings.profileSaved": "Profile updated successfully.",
    "settings.passwordTitle": "Change Password",
    "settings.passwordHint": "Minimum 6 characters required",
    "settings.currentPassword": "Current Password",
    "settings.newPassword": "New Password",
    "settings.confirmPassword": "Confirm New Password",
    "settings.updatePassword": "Update Password",
    "settings.passwordSaved": "Password changed successfully.",
    "settings.passwordMinError": "New password must be at least 6 characters.",
    "settings.passwordMismatch": "New password and confirmation do not match.",
    "settings.languageTitle": "Display Language",
    "settings.languageDesc": "Choose the interface language for the admin panel (defaults to English).",
    "settings.languageLabel": "Language",
    "settings.saveLanguage": "Save Language",
    "settings.languageSaved": "Language updated.",
    "settings.timezoneTitle": "Display Timezone",
    "settings.timezoneDesc":
      "Database stores timestamps in UTC. Choose the timezone used to display dates & times.",
    "settings.timezoneLabel": "Timezone",
    "settings.saveTimezone": "Save Timezone",
    "settings.timezoneSaved": "Timezone updated to {tz}.",

    // Utils
    "utils.title": "Utils — Docker Logs",
    "utils.subtitle": "Inspect live stdout/stderr logs from Docker containers on the server.",
    "utils.reloadContainers": "Reload Containers",
    "utils.containers": "Containers ({count})",
    "utils.noContainers": "No containers found.",
    "utils.selectContainer": "Select a container",
    "utils.filterPlaceholder": "Filter logs...",
    "utils.lastLines": "Last {n} lines",
    "utils.autoRefresh": "Auto (5s)",
    "utils.saveFile": "Save",
    "utils.selectLogPrompt": "Select a container to view logs.",
    "utils.noLogOutput": "No log output.",

    // Plans
    "plans.title": "Plans",
    "plans.subtitle": "Manage subscription plans, pricing, discounts, and availability.",
    "plans.addPlan": "Add Plan",
    "plans.editPlan": "Edit Plan",
    "plans.empty": "No plans found.",
    "plans.active": "Active",
    "plans.inactive": "Inactive",
    "plans.activate": "Activate",
    "plans.deactivate": "Deactivate",
    "plans.edit": "Edit",
    "plans.name": "Plan Name",
    "plans.type": "Plan Type",
    "plans.billingPeriod": "Billing Period",
    "plans.monthly": "Monthly",
    "plans.yearly": "Yearly",
    "plans.currency": "Currency",
    "plans.originalPrice": "Original Price / Seat",
    "plans.discountPct": "Discount (%)",
    "plans.finalPrice": "Final Price / Seat",
    "plans.minSeats": "Min Seats",
    "plans.maxSeats": "Max Seats",
    "plans.includedSeats": "Included Seats",
    "plans.sortOrder": "Sort Order",
    "plans.features": "Features (one per line)",
    "plans.isActive": "Active (visible to users)",
    "plans.cancel": "Cancel",
    "plans.savePlan": "Save Plan",
    "plans.createSuccess": "Plan created successfully.",
    "plans.updateSuccess": "Plan updated successfully.",
    "plans.statusSuccess": "Plan status updated.",
    "plans.seatsInfo": "Min {min} / Max {max} / Included {included}",
    "plans.unlimitedSeats": "Unlimited seats",
  },
  id: {
    // Navigation & Layout
    "nav.dashboard": "Dashboard",
    "nav.users": "Pengguna",
    "nav.plans": "Paket",
    "nav.payments": "Pembayaran",
    "nav.vouchers": "Voucher",
    "nav.feedback": "Feedback",
    "nav.releases": "Rilis",
    "nav.settings": "Pengaturan",
    "nav.utils": "Utilitas",
    "nav.minimizeSidebar": "Kecilkan sidebar",
    "nav.expandSidebar": "Perluas sidebar",
    "nav.updateProfile": "Ubah Profil",
    "nav.changePassword": "Ubah Password",
    "nav.signOut": "Keluar",

    // Common
    "common.refresh": "Muat Ulang",
    "common.search": "Cari",
    "common.all": "Semua",
    "common.pending": "Menunggu",
    "common.done": "Selesai",
    "common.approved": "Disetujui",
    "common.rejected": "Ditolak",
    "common.previous": "Sebelumnya",
    "common.next": "Berikutnya",
    "common.pageOf": "Halaman {page} dari {total}",
    "common.details": "Detail",
    "common.save": "Simpan",
    "common.copy": "Salin",
    "common.copied": "Tersalin",

    // Dashboard
    "dashboard.title": "Dashboard",
    "dashboard.subtitle": "Ringkasan pengguna, workspace, upgrade, perpanjangan, dan pendapatan.",
    "dashboard.totalUsers": "Total Pengguna",
    "dashboard.proUsers": "Pengguna Pro",
    "dashboard.freeUsers": "Pengguna Free",
    "dashboard.totalWorkspaces": "Total Workspace",
    "dashboard.rangeRevenue": "Pendapatan Periode",
    "dashboard.registrations": "Registrasi",
    "dashboard.registrationsSub": "Pendaftaran pengguna harian",
    "dashboard.upgrades": "Upgrade Pro",
    "dashboard.upgradesSub": "Langganan baru harian",
    "dashboard.renewals": "Perpanjangan",
    "dashboard.renewalsSub": "Perpanjangan langganan harian",
    "dashboard.noData": "Tidak ada data pada rentang ini",

    // Users
    "users.title": "Pengguna",
    "users.subtitle": "Kelola pengguna terdaftar, paket langganan, dan invoice ({total} total).",
    "users.searchPlaceholder": "Cari nama atau email...",
    "users.allPlans": "Semua paket",
    "users.allStatuses": "Semua status",
    "users.colUser": "Pengguna",
    "users.colVerified": "Terverifikasi",
    "users.colPlan": "Paket",
    "users.colStatus": "Status",
    "users.colSubEnds": "Berakhir",
    "users.colJoined": "Bergabung",
    "users.colAction": "Aksi",
    "users.empty": "Pengguna tidak ditemukan.",
    "users.workspacesJoined": "Workspace Diikuti",
    "users.subEnd": "Akhir Langganan",
    "users.upgradeToPro": "Ubah Free ke Pro",
    "users.extendPro": "Perpanjang Pro",
    "users.manualInvoiceHint": "Invoice Rp 0 (Manual Admin)",
    "users.daysUnit": "hari",
    "users.notePlaceholder": "Keterangan manual admin (misal: Trial Pro 7 hari / Bonus)",
    "users.activatePro": "Aktifkan Pro",
    "users.extendProBtn": "Perpanjang Pro",
    "users.proNoteRequired": "Keterangan wajib diisi.",
    "users.proDaysMin": "Durasi minimal 1 hari.",
    "users.proSuccess": "Pro berhasil ditambahkan {days} hari (Invoice Rp 0 tercatat).",
    "users.proFailed": "Gagal memperbarui paket Pro",
    "users.invoices": "Invoice",
    "users.noInvoices": "Belum ada invoice.",
    "users.invType": "Tipe",
    "users.invAmount": "Nominal",
    "users.invMethodNote": "Metode / Keterangan",
    "users.invStatus": "Status",
    "users.invDate": "Tanggal",

    // Payments
    "payments.title": "Metode Pembayaran",
    "payments.subtitle": "Aktifkan atau nonaktifkan kanal pembayaran Duitku saat checkout.",
    "payments.saveActive": "Simpan Aktif ({count})",
    "payments.saved": "Metode pembayaran aktif diperbarui.",
    "payments.empty": "Tidak ada metode pembayaran",

    // Feedback
    "feedback.title": "Feedback",
    "feedback.subtitle": "Tanggapi laporan bug dan masukan pengguna ({total} total).",
    "feedback.searchPlaceholder": "Cari subjek, pengguna...",
    "feedback.empty": "Feedback tidak ditemukan.",
    "feedback.selectPrompt": "Pilih percakapan feedback",
    "feedback.selectHint": "Pilih item di daftar untuk melihat info sistem dan membalas.",
    "feedback.markDone": "Tandai Selesai",
    "feedback.reopen": "Buka Kembali",
    "feedback.replyPlaceholder": "Tulis balasan untuk pengguna...",
    "feedback.markDoneOnReply": "Tandai selesai setelah mengirim",
    "feedback.sendReply": "Kirim Balasan",

    // Releases
    "releases.title": "Rilis",
    "releases.subtitle": "Tinjau, setujui, atau tolak rilis aplikasi desktop.",
    "releases.empty": "Rilis tidak ditemukan.",
    "releases.detail": "Detail",

    // Settings / Profile
    "settings.title": "Akun & Pengaturan",
    "settings.subtitle": "Perbarui profil admin, password, bahasa, dan zona waktu tampilan.",
    "settings.profileTitle": "Profil Admin",
    "settings.name": "Nama",
    "settings.email": "Email",
    "settings.saveProfile": "Simpan Profil",
    "settings.profileSaved": "Profil berhasil diperbarui.",
    "settings.passwordTitle": "Ubah Password",
    "settings.passwordHint": "Minimal 6 karakter",
    "settings.currentPassword": "Password Saat Ini",
    "settings.newPassword": "Password Baru",
    "settings.confirmPassword": "Konfirmasi Password Baru",
    "settings.updatePassword": "Perbarui Password",
    "settings.passwordSaved": "Password berhasil diubah.",
    "settings.passwordMinError": "Password baru minimal 6 karakter.",
    "settings.passwordMismatch": "Password baru dan konfirmasi tidak cocok.",
    "settings.languageTitle": "Bahasa Tampilan",
    "settings.languageDesc": "Pilih bahasa antarmuka panel admin (default Bahasa Inggris).",
    "settings.languageLabel": "Bahasa",
    "settings.saveLanguage": "Simpan Bahasa",
    "settings.languageSaved": "Bahasa berhasil diperbarui.",
    "settings.timezoneTitle": "Zona Waktu Tampilan",
    "settings.timezoneDesc":
      "Database menyimpan waktu dalam UTC. Pilih zona waktu untuk menampilkan tanggal & jam.",
    "settings.timezoneLabel": "Zona Waktu",
    "settings.saveTimezone": "Simpan Zona Waktu",
    "settings.timezoneSaved": "Zona waktu diubah ke {tz}.",

    // Utils
    "utils.title": "Utilitas — Log Docker",
    "utils.subtitle": "Pantau log stdout/stderr langsung dari container Docker di server.",
    "utils.reloadContainers": "Muat Ulang Container",
    "utils.containers": "Container ({count})",
    "utils.noContainers": "Container tidak ditemukan.",
    "utils.selectContainer": "Pilih container",
    "utils.filterPlaceholder": "Filter log...",
    "utils.lastLines": "{n} baris terakhir",
    "utils.autoRefresh": "Otomatis (5d)",
    "utils.saveFile": "Simpan",
    "utils.selectLogPrompt": "Pilih container untuk melihat log.",
    "utils.noLogOutput": "Belum ada output log.",

    // Plans
    "plans.title": "Paket (Plans)",
    "plans.subtitle": "Kelola paket langganan, harga, diskon, dan status aktif.",
    "plans.addPlan": "Tambah Paket",
    "plans.editPlan": "Edit Paket",
    "plans.empty": "Belum ada paket.",
    "plans.active": "Aktif",
    "plans.inactive": "Nonaktif",
    "plans.activate": "Aktifkan",
    "plans.deactivate": "Nonaktifkan",
    "plans.edit": "Edit",
    "plans.name": "Nama Paket",
    "plans.type": "Tipe Paket",
    "plans.billingPeriod": "Periode Tagihan",
    "plans.monthly": "Bulanan (monthly)",
    "plans.yearly": "Tahunan (yearly)",
    "plans.currency": "Mata Uang",
    "plans.originalPrice": "Harga Normal / Seat",
    "plans.discountPct": "Diskon (%)",
    "plans.finalPrice": "Harga Akhir / Seat",
    "plans.minSeats": "Min Seat",
    "plans.maxSeats": "Max Seat",
    "plans.includedSeats": "Included Seat",
    "plans.sortOrder": "Urutan",
    "plans.features": "Fitur (satu per baris)",
    "plans.isActive": "Aktif (tampil untuk pengguna)",
    "plans.cancel": "Batal",
    "plans.savePlan": "Simpan Paket",
    "plans.createSuccess": "Paket berhasil ditambahkan.",
    "plans.updateSuccess": "Paket berhasil diperbarui.",
    "plans.statusSuccess": "Status paket berhasil diperbarui.",
    "plans.seatsInfo": "Min {min} / Max {max} / Termasuk {included}",
    "plans.unlimitedSeats": "Seat tidak terbatas",
  },
} as const;

export type TranslationKey = keyof typeof TRANSLATIONS.en;

interface I18nContextValue {
  lang: Language;
  setLang: (lang: Language) => void;
  t: (key: TranslationKey, vars?: Record<string, string | number>) => string;
}

const I18nContext = createContext<I18nContextValue | null>(null);

export function I18nProvider({ children }: { children: ReactNode }) {
  const [lang, setLangState] = useState<Language>(() => {
    const saved = localStorage.getItem(LANG_STORAGE_KEY);
    return saved === "id" ? "id" : "en";
  });

  const setLang = useCallback((next: Language) => {
    localStorage.setItem(LANG_STORAGE_KEY, next);
    setLangState(next);
  }, []);

  const t = useCallback(
    (key: TranslationKey, vars?: Record<string, string | number>) => {
      let text: string = TRANSLATIONS[lang][key] ?? TRANSLATIONS.en[key] ?? key;
      if (vars) {
        for (const [k, v] of Object.entries(vars)) {
          text = text.replaceAll(`{${k}}`, String(v));
        }
      }
      return text;
    },
    [lang],
  );

  return <I18nContext.Provider value={{ lang, setLang, t }}>{children}</I18nContext.Provider>;
}

export function useI18n(): I18nContextValue {
  const ctx = useContext(I18nContext);
  if (!ctx) {
    throw new Error("useI18n must be used inside I18nProvider");
  }
  return ctx;
}
