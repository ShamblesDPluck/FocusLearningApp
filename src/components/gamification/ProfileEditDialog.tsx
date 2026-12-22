import { useEffect, useRef, useState } from 'react';
import { Camera, Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Field, Input, Select } from '@/components/ui/input';
import { api, extractErrorMessage } from '@/lib/api';
import { initials, cn } from '@/lib/utils';
import { resolveAssetUrl } from '@/components/layout/navigation';
import { toast } from '@/stores/toast';
import type { ProfileResponse } from './types';

interface ProfileEditDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  profile: ProfileResponse;
  onSaved: (profile: ProfileResponse) => void;
}

export function ProfileEditDialog({ open, onOpenChange, profile, onSaved }: ProfileEditDialogProps) {
  const [name, setName] = useState(profile.profile.name);
  const [title, setTitle] = useState(profile.profile.title);
  const [avatar, setAvatar] = useState(profile.profile.avatar);
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (open) {
      setName(profile.profile.name);
      setTitle(profile.profile.title);
      setAvatar(profile.profile.avatar);
      setError(null);
    }
  }, [open, profile]);

  const unlockedTitles = profile.titles.filter((t) => t.unlocked);
  const avatarUrl = resolveAssetUrl(avatar);

  const handleFile = async (file: File | undefined) => {
    if (!file) return;
    setUploading(true);
    setError(null);
    try {
      const res = await api.upload<{ file?: { id?: string } }>('/files/upload?kind=avatar', file);
      const id = res.file?.id;
      if (!id) throw new Error('Der Upload lieferte keine Datei-ID.');
      setAvatar(id);
      toast.success('Profilbild hochgeladen', 'Klicke auf „Speichern“, um es zu übernehmen.');
    } catch (err) {
      const message = extractErrorMessage(err);
      setError(`Profilbild konnte nicht hochgeladen werden: ${message}`);
    } finally {
      setUploading(false);
      if (fileRef.current) fileRef.current.value = '';
    }
  };

  const handleSave = async () => {
    const cleanName = name.trim();
    if (!cleanName) {
      setError('Bitte gib einen Namen ein.');
      return;
    }
    setSaving(true);
    setError(null);
    try {
      const res = await api.put<{ ok: boolean; profile: ProfileResponse }>('/gamification/profile', {
        name: cleanName,
        title,
        avatar,
      });
      onSaved(res.profile);
      toast.success('Profil gespeichert');
      onOpenChange(false);
    } catch (err) {
      setError(extractErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent size="md">
        <DialogHeader>
          <DialogTitle>Profil bearbeiten</DialogTitle>
          <DialogDescription>Name, Profilbild und aktiven Titel anpassen. Alle Angaben bleiben lokal auf diesem PC.</DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          <div className="flex items-center gap-4 rounded-xl border border-border bg-card2 p-3.5">
            <div className="relative">
              {avatarUrl ? (
                <img src={avatarUrl} alt="Profilbild" className="h-16 w-16 rounded-full border border-border object-cover" />
              ) : (
                <span className="flex h-16 w-16 items-center justify-center rounded-full border border-primary/25 bg-primary/12 text-lg font-semibold text-primary">
                  {initials(name || 'L') || 'L'}
                </span>
              )}
              {uploading ? (
                <span className="absolute inset-0 flex items-center justify-center rounded-full bg-black/55">
                  <Loader2 className="h-5 w-5 animate-spin text-white" />
                </span>
              ) : null}
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-sm font-medium text-foreground">Profilbild</p>
              <p className="mt-0.5 text-xs text-muted">PNG, JPG, WEBP oder GIF – wird lokal gespeichert.</p>
              <div className="mt-2 flex flex-wrap gap-2">
                <input
                  ref={fileRef}
                  type="file"
                  accept="image/png,image/jpeg,image/webp,image/gif"
                  className="hidden"
                  onChange={(event) => void handleFile(event.target.files?.[0])}
                />
                <Button size="xs" variant="secondary" loading={uploading} onClick={() => fileRef.current?.click()}>
                  <Camera className="h-3.5 w-3.5" /> Bild auswählen
                </Button>
                {avatar ? (
                  <Button size="xs" variant="ghost" onClick={() => setAvatar('')} disabled={uploading}>
                    Entfernen
                  </Button>
                ) : null}
              </div>
            </div>
          </div>

          <Field label="Anzeigename" htmlFor="profile-name">
            <Input
              id="profile-name"
              value={name}
              maxLength={60}
              onChange={(event) => setName(event.target.value)}
              placeholder="Dein Name"
              autoFocus
            />
          </Field>

          <Field label="Aktiver Titel" htmlFor="profile-title" hint="Weitere Titel werden mit steigendem Level freigeschaltet.">
            <Select id="profile-title" value={title} onChange={(event) => setTitle(event.target.value)}>
              {!unlockedTitles.some((t) => t.title === title) && title ? (
                <option value={title}>{title}</option>
              ) : null}
              {unlockedTitles.map((t) => (
                <option key={t.id} value={t.title}>
                  {t.title} (ab Level {t.level})
                </option>
              ))}
            </Select>
          </Field>

          {error ? (
            <p className={cn('rounded-lg border border-danger/25 bg-danger/8 px-3 py-2 text-xs text-danger')} role="alert">
              {error}
            </p>
          ) : null}
        </div>

        <DialogFooter>
          <Button variant="ghost" onClick={() => onOpenChange(false)} disabled={saving || uploading}>
            Abbrechen
          </Button>
          <Button onClick={() => void handleSave()} loading={saving} disabled={uploading}>
            Speichern
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
