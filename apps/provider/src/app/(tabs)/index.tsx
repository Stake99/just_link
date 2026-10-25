import { router, useFocusEffect } from 'expo-router';
import { SymbolView } from 'expo-symbols';
import { useCallback, useEffect, useState } from 'react';
import { Alert, Linking, Platform, ScrollView, StyleSheet, Switch, View } from 'react-native';
import QRCode from 'react-native-qrcode-svg';
import Animated, {
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Button, Card } from '@/components/ui';
import { BottomTabInset, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { useAuth } from '@/lib/auth';
import { setAvailable, useCompany } from '@/lib/company';
import { profileUrl } from '@/lib/firebase';
import {
  canWriteStickers,
  onPhoneSharingStopped,
  phoneShareMode,
  startPhoneSharing,
  stopPhoneSharing,
  writeSticker,
} from '@/lib/nfc';

export default function ShareScreen() {
  const { user } = useAuth();
  const company = useCompany(user?.uid);
  const theme = useTheme();

  if (company === undefined) return <ThemedView style={styles.flex} />;

  return (
    <ThemedView style={styles.flex}>
      <SafeAreaView style={styles.flex} edges={['top']}>
        <ScrollView contentContainerStyle={styles.container}>
          {company === null ? (
            <Card>
              <ThemedText type="smallBold">Set up your company profile</ThemedText>
              <ThemedText themeColor="textSecondary">
                Add your company name, description and contact details. This is what clients get when you tap phones.
              </ThemedText>
              <Button title="Set up profile" onPress={() => router.navigate('/profile')} />
            </Card>
          ) : (
            <>
              <View style={styles.titleRow}>
                <ThemedText type="subtitle" numberOfLines={1} style={styles.flex}>
                  {company.name}
                </ThemedText>
              </View>

              <Card style={styles.row}>
                <View style={styles.flex}>
                  <ThemedText type="smallBold">{company.available ? 'Available' : 'Unavailable'}</ThemedText>
                  <ThemedText type="small" themeColor="textSecondary">
                    Changes the automatic WhatsApp reply clients receive.
                  </ThemedText>
                </View>
                <Switch
                  value={company.available}
                  onValueChange={(v) => setAvailable(user!.uid, v)}
                  trackColor={{ true: theme.success }}
                />
              </Card>

              <TapPanel url={profileUrl(company.slug)} />
            </>
          )}
        </ScrollView>
      </SafeAreaView>
    </ThemedView>
  );
}

function TapPanel({ url }: { url: string }) {
  const [{ supported, enabled }, setStatus] = useState(phoneShareMode);
  const [sharing, setSharing] = useState(false);
  const [showQr, setShowQr] = useState(false);
  const [stickers, setStickers] = useState(false);
  const [writing, setWriting] = useState(false);

  useEffect(() => {
    canWriteStickers().then(setStickers);
    const sub = onPhoneSharingStopped(() => setSharing(false));
    return () => sub.remove();
  }, []);

  // Android: emulate the tag only while this screen is focused. iPhone (with entitlement) opens a
  // 60-second system sheet, so it starts from a button instead.
  useFocusEffect(
    useCallback(() => {
      const status = phoneShareMode();
      setStatus(status);
      if (Platform.OS !== 'android' || !status.supported || !status.enabled) return;
      startPhoneSharing(url)
        .then(() => setSharing(true))
        .catch(() => setSharing(false));
      return () => {
        stopPhoneSharing().catch(() => {});
        setSharing(false);
      };
    }, [url]),
  );

  async function onWriteSticker() {
    setWriting(true);
    try {
      await writeSticker(url);
      if (Platform.OS === 'android') Alert.alert('Sticker ready', 'Tap it on any phone to share your profile.');
    } catch (err) {
      const message = String(err);
      if (!/cancel/i.test(message)) Alert.alert('Could not write sticker', 'Hold the sticker still against your phone and try again.');
    } finally {
      setWriting(false);
    }
  }

  return (
    <>
      {supported ? (
        <Card style={styles.tapCard}>
          <Pulse active={sharing} />
          <ThemedText type="smallBold" style={styles.center}>
            {!enabled
              ? 'Turn on NFC to share'
              : sharing
                ? 'Ready — hold the back of your phone to theirs'
                : 'Tap to share'}
          </ThemedText>
          {!enabled && Platform.OS === 'android' && (
            <Button variant="secondary" title="Open NFC settings" onPress={() => Linking.sendIntent('android.settings.NFC_SETTINGS')} />
          )}
          {Platform.OS === 'ios' && enabled && (
            <Button
              title={sharing ? 'Sharing…' : 'Start sharing'}
              disabled={sharing}
              onPress={() => {
                setSharing(true);
                startPhoneSharing(url).catch(() => setSharing(false));
              }}
            />
          )}
          <ThemedText type="small" themeColor="textSecondary" style={styles.center}>
            Their phone shows a notification that opens your profile. No app needed.
          </ThemedText>
        </Card>
      ) : (
        <Card>
          <ThemedText type="smallBold">Tap with an NFC sticker</ThemedText>
          <ThemedText themeColor="textSecondary">
            {Platform.OS === 'ios'
              ? 'iPhones can’t act as an NFC tag for other phones. Stick an NFC sticker or MagSafe NFC card (NTAG215 or NTAG216) on the back of your phone, write your link to it once, then tap phones as usual.'
              : 'This phone can’t act as an NFC tag. Write your link to an NFC sticker or card (NTAG215 or NTAG216) and tap that on the client’s phone.'}
          </ThemedText>
        </Card>
      )}

      {stickers && (
        <Button
          variant={supported ? 'secondary' : 'primary'}
          title="Write link to NFC sticker"
          loading={writing}
          onPress={onWriteSticker}
        />
      )}

      <Button variant="secondary" title={showQr ? 'Hide QR code' : 'Show QR code'} onPress={() => setShowQr(!showQr)} />
      {showQr && (
        <Card style={styles.qr}>
          <View style={styles.qrInner}>
            <QRCode value={url} size={220} backgroundColor="#FFFFFF" color="#000000" />
          </View>
          <ThemedText type="small" themeColor="textSecondary" style={styles.center} selectable>
            {url}
          </ThemedText>
        </Card>
      )}
      <View style={{ height: BottomTabInset }} />
    </>
  );
}

function Pulse({ active }: { active: boolean }) {
  const theme = useTheme();
  const reduceMotion = useReducedMotion();
  const progress = useSharedValue(0);

  useEffect(() => {
    if (active && !reduceMotion) {
      progress.value = withRepeat(withTiming(1, { duration: 1600, easing: Easing.out(Easing.quad) }), -1, false);
    } else {
      progress.value = 0;
    }
  }, [active, reduceMotion, progress]);

  const ring = useAnimatedStyle(() => ({
    opacity: 0.35 * (1 - progress.value),
    transform: [{ scale: 1 + progress.value * 0.6 }],
  }));

  return (
    <View style={styles.pulse}>
      <Animated.View style={[styles.ring, { backgroundColor: theme.accent }, ring]} />
      <View style={[styles.dot, { backgroundColor: active ? theme.accent : theme.backgroundSelected }]}>
        <SymbolView
          name={{ ios: 'wave.3.right', android: 'contactless', web: 'contactless' }}
          size={48}
          tintColor={active ? theme.onAccent : theme.textSecondary}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  container: { padding: Spacing.three, gap: Spacing.three },
  titleRow: { flexDirection: 'row', alignItems: 'center', paddingTop: Spacing.two },
  row: { flexDirection: 'row', alignItems: 'center', gap: Spacing.three },
  tapCard: { alignItems: 'stretch', paddingVertical: Spacing.five, gap: Spacing.three },
  center: { textAlign: 'center' },
  pulse: { alignSelf: 'center', width: 140, height: 140, alignItems: 'center', justifyContent: 'center' },
  ring: { position: 'absolute', width: 120, height: 120, borderRadius: 60 },
  dot: { width: 120, height: 120, borderRadius: 60, alignItems: 'center', justifyContent: 'center' },
  qr: { alignItems: 'center' },
  qrInner: { padding: Spacing.three, backgroundColor: '#FFFFFF', borderRadius: 12 },
});
