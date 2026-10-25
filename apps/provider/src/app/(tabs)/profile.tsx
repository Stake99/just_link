import { signOut } from 'firebase/auth';
import { useState } from 'react';
import { Alert, KeyboardAvoidingView, Platform, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Button, Card, Field } from '@/components/ui';
import { BottomTabInset, Spacing } from '@/constants/theme';
import { useAuth } from '@/lib/auth';
import {
  DEFAULT_AUTO_REPLY_AVAILABLE,
  DEFAULT_AUTO_REPLY_BUSY,
  saveCompany,
  SlugTakenError,
  toSlug,
  useCompany,
  type Company,
} from '@/lib/company';
import { auth, profileUrl } from '@/lib/firebase';

const EMPTY: Company = { name: '', slug: '', description: '', available: true };

export default function ProfileScreen() {
  const { user } = useAuth();
  const saved = useCompany(user?.uid);

  if (saved === undefined) return <ThemedView style={styles.flex} />;
  // Remount once the first save lands so the form picks up the stored profile.
  return <ProfileForm key={saved ? 'saved' : 'new'} saved={saved} />;
}

function ProfileForm({ saved }: { saved: Company | null }) {
  const { user } = useAuth();
  const [form, setForm] = useState<Company>(saved ?? EMPTY);
  const [slugEdited, setSlugEdited] = useState(!!saved);
  const [saving, setSaving] = useState(false);

  const set = (key: keyof Company) => (value: string) =>
    setForm((f) => {
      const next = { ...f, [key]: value };
      if (key === 'name' && !slugEdited) next.slug = toSlug(value);
      if (key === 'slug') next.slug = toSlug(value);
      return next;
    });

  async function onSave() {
    if (!user) return;
    if (!form.name.trim() || form.slug.length < 2) {
      Alert.alert('Missing details', 'Add your company name and a link name of at least 2 characters.');
      return;
    }
    setSaving(true);
    try {
      await saveCompany(user.uid, { ...form, name: form.name.trim() }, saved?.slug);
      Alert.alert('Saved', 'Your profile is live.');
    } catch (err) {
      Alert.alert(
        'Could not save',
        err instanceof SlugTakenError ? 'That link name is taken. Try another one.' : 'Please check your connection and try again.',
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <ThemedView style={styles.flex}>
      <SafeAreaView style={styles.flex} edges={['top']}>
        <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
          <ScrollView contentContainerStyle={styles.container} keyboardShouldPersistTaps="handled">
            <ThemedText type="subtitle">Profile</ThemedText>

            <Card>
              <ThemedText type="smallBold">Company</ThemedText>
              <Field label="Company name" value={form.name} onChangeText={set('name')} autoComplete="organization" />
              <Field
                label="Link name"
                value={form.slug}
                onChangeText={(v) => {
                  setSlugEdited(true);
                  set('slug')(v);
                }}
                autoCapitalize="none"
                autoCorrect={false}
                hint={form.slug ? profileUrl(form.slug) : 'Used in the link clients receive'}
              />
              <Field
                label="Description"
                value={form.description}
                onChangeText={set('description')}
                multiline
                maxLength={2000}
                placeholder="What you do, areas you serve, opening hours…"
              />
              <Field
                label="Logo URL"
                value={form.logoUrl ?? ''}
                onChangeText={set('logoUrl')}
                autoCapitalize="none"
                keyboardType="url"
                placeholder="https://…"
              />
            </Card>

            <Card>
              <ThemedText type="smallBold">Contact details</ThemedText>
              <Field label="Phone" value={form.phone ?? ''} onChangeText={set('phone')} keyboardType="phone-pad" autoComplete="tel" placeholder="+27 11 123 4567" />
              <Field
                label="WhatsApp number"
                value={form.whatsappNumber ?? ''}
                onChangeText={set('whatsappNumber')}
                keyboardType="phone-pad"
                placeholder="+27 82 123 4567"
              />
              <Field label="Email" value={form.email ?? ''} onChangeText={set('email')} keyboardType="email-address" autoCapitalize="none" autoComplete="email" />
              <Field label="Website" value={form.website ?? ''} onChangeText={set('website')} keyboardType="url" autoCapitalize="none" />
              <Field label="Address" value={form.address ?? ''} onChangeText={set('address')} autoComplete="street-address" />
            </Card>

            <Card>
              <ThemedText type="smallBold">Automatic WhatsApp reply</ThemedText>
              <ThemedText type="small" themeColor="textSecondary">
                Sent straight away when a client sends an enquiry. Leave a box empty to use the default.
              </ThemedText>
              <Field
                label="When you’re available"
                value={form.autoReplyAvailable ?? ''}
                onChangeText={set('autoReplyAvailable')}
                multiline
                maxLength={500}
                placeholder={DEFAULT_AUTO_REPLY_AVAILABLE}
              />
              <Field
                label="When you’re unavailable"
                value={form.autoReplyBusy ?? ''}
                onChangeText={set('autoReplyBusy')}
                multiline
                maxLength={500}
                placeholder={DEFAULT_AUTO_REPLY_BUSY}
              />
            </Card>

            <Button title={saved ? 'Save changes' : 'Create profile'} onPress={onSave} loading={saving} />
            <Button variant="secondary" title="Sign out" onPress={() => signOut(auth)} />
            <ThemedText type="small" themeColor="textSecondary" style={styles.center}>
              Signed in as {user?.email}
            </ThemedText>
            <View style={{ height: BottomTabInset }} />
          </ScrollView>
        </KeyboardAvoidingView>
      </SafeAreaView>
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  container: { padding: Spacing.three, gap: Spacing.three },
  center: { textAlign: 'center' },
});
