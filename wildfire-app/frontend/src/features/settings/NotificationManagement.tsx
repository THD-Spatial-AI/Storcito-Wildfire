import React, { useState } from 'react';
import { Send, CheckCircle2, AlertCircle, Loader2, Server, Database, Globe, Map, Zap } from 'lucide-react';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@spatialhub/ui';
import { FilterDropdown } from '@/components/ui/FilterDropdown';
import { notificationsService } from '@/features/notifications/services/notifications';
import { useTranslation } from '@/i18n';

// shared field style
const FIELD_CLASS =
  'h-9 w-full rounded-lg border border-input bg-background px-3 text-sm text-foreground shadow-sm transition-colors placeholder:text-muted-foreground hover:border-foreground/20 focus-visible:border-ring focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-ring/30';
const MESSAGE_MAX = 200;

const pad = (n: number) => n.toString().padStart(2, '0');

// styled time select
const TimePart = ({ label, value, values, onChange }: { label: string; value: number; values: number[]; onChange: (value: number) => void }) => (
  <Select value={String(value)} onValueChange={(v) => onChange(Number.parseInt(v))}>
    <SelectTrigger aria-label={label} className="h-9 w-[4.5rem] bg-background shadow-sm">
      <SelectValue />
    </SelectTrigger>
    <SelectContent className="max-h-64">
      {values.map((v) => (
        <SelectItem key={v} value={String(v)}>{pad(v)}</SelectItem>
      ))}
    </SelectContent>
  </Select>
);

interface NotificationForm {
  service: string;
  date: string;
  hour: number;
  minute: number;
  message: string;
}

const NotificationManagement: React.FC = () => {
  const { t } = useTranslation();
  const [form, setForm] = useState<NotificationForm>({
    service: '',
    date: new Date().toISOString().split('T')[0],
    hour: 12,
    minute: 0,
    message: '',
  });
  const [isSending, setIsSending] = useState(false);
  const [successMessage, setSuccessMessage] = useState('');
  const [errorMessage, setErrorMessage] = useState('');

  const services = [
    { value: 'webservice', label: t('settings.sendNotification.services.webService'), icon: <Globe className="h-3.5 w-3.5" /> },
    { value: 'geoserver', label: t('settings.sendNotification.services.geoServer'), icon: <Server className="h-3.5 w-3.5" /> },
    { value: 'database', label: t('settings.sendNotification.services.database'), icon: <Database className="h-3.5 w-3.5" /> },
    { value: 'api', label: t('settings.sendNotification.services.api'), icon: <Zap className="h-3.5 w-3.5" /> },
    { value: 'map', label: t('settings.sendNotification.services.mapService'), icon: <Map className="h-3.5 w-3.5" /> },
  ];

  const hours = Array.from({ length: 24 }, (_, i) => i);
  const minutes = [0, 15, 30, 45];

  const today = new Date().toISOString().split('T')[0];

  const getTimeString = () => {
    return `${pad(form.hour)}:${pad(form.minute)}`;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    
    if (!form.service || !form.date || !form.message.trim()) {
      return;
    }

    setIsSending(true);
    setSuccessMessage('');
    setErrorMessage('');

    try {
      await notificationsService.sendMaintenance({
        service: form.service,
        scheduled_date: form.date,
        scheduled_time: getTimeString(),
        message: form.message,
        type: 'maintenance',
      });

      setSuccessMessage(t('settings.sendNotification.sent'));
      setForm({ service: '', date: today, hour: 12, minute: 0, message: '' });
      setTimeout(() => setSuccessMessage(''), 3000);
    } catch (error: unknown) {
      let message = t('settings.sendNotification.failedToSend');
      if (typeof error === 'object' && error !== null) {
        const maybeAxiosError = error as { response?: { data?: { error?: string } } };
        message = maybeAxiosError.response?.data?.error || message;
      }
      setErrorMessage(message);
    } finally {
      setIsSending(false);
    }
  };

  const handleChange = (field: keyof NotificationForm, value: string | number) => {
    setForm((prev) => ({ ...prev, [field]: value }));
  };

  const isFormValid = form.service && form.date && form.message.trim();

  return (
    <form onSubmit={handleSubmit} className="max-w-xl space-y-4">
      <div className="space-y-1.5">
        <span className="text-sm font-medium text-foreground">{t('settings.sendNotification.serviceLabel', 'Affected service')}</span>
        {/* same as workspace */}
        <FilterDropdown
          options={services}
          value={form.service}
          onChange={(value) => handleChange('service', value)}
          placeholder={t('settings.sendNotification.selectService')}
          className="h-9 w-full"
        />
      </div>

      <fieldset className="space-y-1.5">
        <legend className="text-sm font-medium text-foreground">{t('settings.sendNotification.whenLabel', 'Scheduled for')}</legend>
        <div className="flex flex-wrap items-center gap-2">
          <input
            type="date"
            value={form.date}
            min={today}
            onChange={(e) => handleChange('date', e.target.value)}
            aria-label={t('settings.sendNotification.dateLabel', 'Date')}
            className={`${FIELD_CLASS} w-auto min-w-[10rem] flex-1`}
          />
          {/* hour and minute */}
          <div className="flex items-center gap-1">
            <TimePart label={t('settings.sendNotification.hourLabel', 'Hour')} value={form.hour} values={hours} onChange={(v) => handleChange('hour', v)} />
            <span className="text-sm text-muted-foreground">:</span>
            <TimePart label={t('settings.sendNotification.minuteLabel', 'Minute')} value={form.minute} values={minutes} onChange={(v) => handleChange('minute', v)} />
          </div>
        </div>
      </fieldset>

      <label className="block space-y-1.5">
        <span className="flex items-baseline justify-between text-sm font-medium text-foreground">
          {t('settings.sendNotification.messageLabel', 'Message to all users')}
          <span className="text-xs font-normal tabular-nums text-muted-foreground">{form.message.length} / {MESSAGE_MAX}</span>
        </span>
        <textarea
          value={form.message}
          onChange={(e) => handleChange('message', e.target.value)}
          placeholder={t('settings.sendNotification.messagePlaceholder')}
          className={`${FIELD_CLASS} h-24 resize-none py-2`}
          maxLength={MESSAGE_MAX}
          required
        />
      </label>

      {successMessage && (
        <p role="status" className="md-fade-in flex items-center gap-2 rounded-lg border border-green-200 bg-green-50 px-3 py-2 text-sm text-green-700 dark:border-green-800 dark:bg-green-900/20 dark:text-green-400">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          {successMessage}
        </p>
      )}
      {errorMessage && (
        <p role="alert" className="md-fade-in flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700 dark:border-red-800 dark:bg-red-900/20 dark:text-red-400">
          <AlertCircle className="h-4 w-4 shrink-0" />
          {errorMessage}
        </p>
      )}

      <button
        type="submit"
        disabled={isSending || !isFormValid}
        className="inline-flex h-9 items-center gap-2 rounded-lg bg-primary px-4 text-sm font-medium text-primary-foreground shadow-sm transition-colors hover:bg-primary/90 disabled:cursor-not-allowed disabled:opacity-50"
      >
        {isSending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
        {isSending ? t('settings.sendNotification.sending') : t('settings.sendNotification.sendToAll', 'Send to all users')}
      </button>
    </form>
  );
};

export default NotificationManagement;
