import { FlatList, Linking, Pressable, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Card } from '@/components/ui';
import { BottomTabInset, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { useAuth } from '@/lib/auth';
import { setEnquiryStatus, useEnquiries, type Enquiry } from '@/lib/company';

export default function EnquiriesScreen() {
  const { user } = useAuth();
  const enquiries = useEnquiries(user?.uid);

  return (
    <ThemedView style={styles.flex}>
      <SafeAreaView style={styles.flex} edges={['top']}>
        <FlatList
          data={enquiries ?? []}
          keyExtractor={(e) => e.id}
          contentContainerStyle={styles.list}
          ListHeaderComponent={<ThemedText type="subtitle">Enquiries</ThemedText>}
          ListEmptyComponent={
            enquiries ? (
              <ThemedText themeColor="textSecondary">
                No enquiries yet. When a client sends one, they get your automatic WhatsApp reply and it shows up here.
              </ThemedText>
            ) : undefined
          }
          renderItem={({ item }) => <EnquiryRow enquiry={item} />}
          ListFooterComponent={<View style={{ height: BottomTabInset }} />}
        />
      </SafeAreaView>
    </ThemedView>
  );
}

function EnquiryRow({ enquiry }: { enquiry: Enquiry }) {
  const theme = useTheme();
  const isNew = enquiry.status === 'new';
  const when = enquiry.createdAt?.toDate().toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });

  function replyOnWhatsApp() {
    setEnquiryStatus(enquiry.id, 'replied').catch(() => {});
    Linking.openURL(`https://wa.me/${enquiry.clientPhone.replace(/[^\d]/g, '')}`);
  }

  return (
    <Card>
      <View style={styles.header}>
        {isNew && <View style={[styles.dot, { backgroundColor: theme.accent }]} />}
        <ThemedText type="smallBold" style={styles.flex} numberOfLines={1}>
          {enquiry.clientName}
        </ThemedText>
        <ThemedText type="small" themeColor="textSecondary">
          {when}
        </ThemedText>
      </View>
      <ThemedText>{enquiry.message}</ThemedText>
      <ThemedText type="small" themeColor="textSecondary">
        {enquiry.clientPhone} · via {enquiry.source === 'whatsapp' ? 'WhatsApp' : 'tap profile'} ·{' '}
        {enquiry.autoReplySent ? 'auto-reply sent' : 'auto-reply not sent'}
      </ThemedText>
      <View style={styles.actions}>
        <Pill label="Reply on WhatsApp" onPress={replyOnWhatsApp} primary />
        <Pill label="Call" onPress={() => Linking.openURL(`tel:${enquiry.clientPhone}`)} />
        {enquiry.status !== 'closed' && <Pill label="Close" onPress={() => setEnquiryStatus(enquiry.id, 'closed')} />}
      </View>
    </Card>
  );
}

function Pill({ label, onPress, primary }: { label: string; onPress: () => void; primary?: boolean }) {
  const theme = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => [
        styles.pill,
        { backgroundColor: primary ? theme.accent : theme.backgroundSelected },
        pressed && { opacity: 0.8 },
      ]}>
      <ThemedText type="smallBold" style={{ color: primary ? theme.onAccent : theme.text }}>
        {label}
      </ThemedText>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  list: { padding: Spacing.three, gap: Spacing.three },
  header: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  dot: { width: 8, height: 8, borderRadius: 4 },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two, marginTop: Spacing.one },
  pill: { paddingHorizontal: Spacing.three, paddingVertical: Spacing.two, borderRadius: 999 },
});
