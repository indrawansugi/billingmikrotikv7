import { useEffect, useState } from 'react';
import { Settings as SettingsIcon, Save, User, Bell, Shield } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { api } from '@/lib/api';
import Card from '@/components/ui/Card';
import Button from '@/components/ui/Button';
import { Field, Input, Select } from '@/components/ui/Field';

export default function Settings() {
  const { user, refreshProfile } = useAuth();
  const [profileForm, setProfileForm] = useState({ full_name: '', phone: '', role: 'admin' });
  const [settings, setSettings] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    if (user) {
      setProfileForm({ full_name: user.full_name, phone: user.phone ?? '', role: user.role });
    }
    fetchSettings();
  }, [user]);

  const fetchSettings = async () => {
    const data = await api.getSettings();
    const map: Record<string, string> = {};
    (data ?? []).forEach((s) => { map[s.key] = s.value; });
    setSettings(map);
  };

  const saveProfile = async () => {
    setSaving(true);
    await api.updateProfile({ full_name: profileForm.full_name, phone: profileForm.phone || undefined });
    await refreshProfile();
    setSaving(false);
    setSaved(true);
    setTimeout(() => setSaved(false), 2000);
  };

  const saveSettings = async () => {
    setSaving(true);
    const entries = [
      { key: 'company_name', value: settings.company_name ?? '', category: 'general' },
      { key: 'alert_offline_threshold', value: settings.alert_offline_threshold ?? '5', category: 'alert' },
      { key: 'alert_high_attenuation_threshold', value: settings.alert_high_attenuation_threshold ?? '-25', category: 'alert' },
      { key: 'alert_critical_attenuation_threshold', value: settings.alert_critical_attenuation_threshold ?? '-28', category: 'alert' },
      { key: 'telegram_bot_token', value: settings.telegram_bot_token ?? '', category: 'notification' },
      { key: 'telegram_chat_id', value: settings.telegram_chat_id ?? '', category: 'notification' },
      { key: 'auto_isolir_enabled', value: settings.auto_isolir_enabled ?? 'false', category: 'billing' },
      { key: 'invoice_reminder_days', value: settings.invoice_reminder_days ?? '3', category: 'billing' },
    ];

    await api.saveSettings(entries);
    setSaving(false);
    setSaved(true);
    setTimeout(() => setSaved(false), 2000);
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Pengaturan</h1>
        <p className="text-sm text-slate-500">Konfigurasi sistem dan profil</p>
      </div>

      {/* Profile */}
      <Card>
        <div className="flex items-center gap-2 border-b border-slate-200 px-5 py-4">
          <User className="h-5 w-5 text-blue-600" />
          <h3 className="text-base font-semibold text-slate-900">Profil Pengguna</h3>
        </div>
        <div className="space-y-4 p-5">
          <div className="grid grid-cols-2 gap-4">
            <Field label="Nama Lengkap" required>
              <Input value={profileForm.full_name} onChange={(e) => setProfileForm({ ...profileForm, full_name: e.target.value })} />
            </Field>
            <Field label="Email">
              <Input value={user?.email ?? ''} disabled />
            </Field>
          </div>
          <div className="grid grid-cols-2 gap-4">
            <Field label="Telepon">
              <Input value={profileForm.phone} onChange={(e) => setProfileForm({ ...profileForm, phone: e.target.value })} />
            </Field>
            <Field label="Role">
              <Input value={profileForm.role} disabled />
            </Field>
          </div>
          <Button onClick={saveProfile} disabled={saving}>
            <Save className="h-4 w-4" /> {saving ? 'Menyimpan...' : 'Simpan Profil'}
          </Button>
          {saved && <span className="ml-3 text-sm text-green-600">Tersimpan!</span>}
        </div>
      </Card>

      {/* General Settings */}
      <Card>
        <div className="flex items-center gap-2 border-b border-slate-200 px-5 py-4">
          <SettingsIcon className="h-5 w-5 text-blue-600" />
          <h3 className="text-base font-semibold text-slate-900">Pengaturan Umum</h3>
        </div>
        <div className="space-y-4 p-5">
          <Field label="Nama Perusahaan">
            <Input value={settings.company_name ?? ''} onChange={(e) => setSettings({ ...settings, company_name: e.target.value })} placeholder="PT ISP Sejahtera" />
          </Field>
        </div>
      </Card>

      {/* Alert Settings */}
      <Card>
        <div className="flex items-center gap-2 border-b border-slate-200 px-5 py-4">
          <Bell className="h-5 w-5 text-orange-500" />
          <h3 className="text-base font-semibold text-slate-900">Pengaturan Alert</h3>
        </div>
        <div className="space-y-4 p-5">
          <div className="grid grid-cols-3 gap-4">
            <Field label="Threshold Offline (menit)">
              <Input type="number" value={settings.alert_offline_threshold ?? '5'} onChange={(e) => setSettings({ ...settings, alert_offline_threshold: e.target.value })} />
            </Field>
            <Field label="Redaman Tinggi (dBm)">
              <Input type="number" value={settings.alert_high_attenuation_threshold ?? '-25'} onChange={(e) => setSettings({ ...settings, alert_high_attenuation_threshold: e.target.value })} />
            </Field>
            <Field label="Redaman Kritis (dBm)">
              <Input type="number" value={settings.alert_critical_attenuation_threshold ?? '-28'} onChange={(e) => setSettings({ ...settings, alert_critical_attenuation_threshold: e.target.value })} />
            </Field>
          </div>
        </div>
      </Card>

      {/* Notification Settings */}
      <Card>
        <div className="flex items-center gap-2 border-b border-slate-200 px-5 py-4">
          <Shield className="h-5 w-5 text-purple-500" />
          <h3 className="text-base font-semibold text-slate-900">Notifikasi Telegram</h3>
        </div>
        <div className="space-y-4 p-5">
          <div className="grid grid-cols-2 gap-4">
            <Field label="Telegram Bot Token">
              <Input type="password" value={settings.telegram_bot_token ?? ''} onChange={(e) => setSettings({ ...settings, telegram_bot_token: e.target.value })} placeholder="123456:ABC-DEF..." />
            </Field>
            <Field label="Telegram Chat ID">
              <Input value={settings.telegram_chat_id ?? ''} onChange={(e) => setSettings({ ...settings, telegram_chat_id: e.target.value })} placeholder="-1001234567890" />
            </Field>
          </div>
          <p className="text-xs text-slate-500">Notifikasi alert akan dikirim ke Telegram jika token dan chat ID diisi.</p>
        </div>
      </Card>

      {/* Billing Settings */}
      <Card>
        <div className="flex items-center gap-2 border-b border-slate-200 px-5 py-4">
          <SettingsIcon className="h-5 w-5 text-green-500" />
          <h3 className="text-base font-semibold text-slate-900">Pengaturan Billing</h3>
        </div>
        <div className="space-y-4 p-5">
          <div className="grid grid-cols-2 gap-4">
            <Field label="Auto Isolir">
              <Select value={settings.auto_isolir_enabled ?? 'false'} onChange={(e) => setSettings({ ...settings, auto_isolir_enabled: e.target.value })}>
                <option value="false">Nonaktif</option>
                <option value="true">Aktif</option>
              </Select>
            </Field>
            <Field label="Reminder Sebelum Jatuh Tempo (hari)">
              <Input type="number" value={settings.invoice_reminder_days ?? '3'} onChange={(e) => setSettings({ ...settings, invoice_reminder_days: e.target.value })} />
            </Field>
          </div>
        </div>
      </Card>

      <div className="flex justify-end">
        <Button onClick={saveSettings} disabled={saving} size="lg">
          <Save className="h-4 w-4" /> {saving ? 'Menyimpan...' : 'Simpan Semua Pengaturan'}
        </Button>
        {saved && <span className="ml-3 self-center text-sm text-green-600">Tersimpan!</span>}
      </div>
    </div>
  );
}
