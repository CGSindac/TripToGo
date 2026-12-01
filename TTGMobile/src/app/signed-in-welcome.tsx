import { Redirect, useLocalSearchParams, useRouter } from 'expo-router';
import { Image, Pressable, ScrollView, StyleSheet, Text } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { signedInDestination, useAccount } from '../data/auth';

const logo = require('../../assets/images/splash-logo.png');

export default function SignedInWelcome() {
  const router = useRouter();
  const { returnTo, placeId } = useLocalSearchParams<{ returnTo?: string; placeId?: string }>();
  const insets = useSafeAreaInsets();
  const account = useAccount();

  if (!account) return null;
  if (account.admin === true) return <Redirect href="/admin" />;

  return (
    <ScrollView style={styles.screen} contentContainerStyle={[styles.content, {
      paddingTop: insets.top + 24, paddingBottom: insets.bottom + 24,
    }]}>
      <Image source={logo} style={styles.logo} resizeMode="contain" accessibilityLabel="TripToGo" />
      <Text accessibilityRole="header" style={styles.heading}>
        Welcome, {account.username}!
      </Text>
      <Pressable accessibilityRole="button" style={({ pressed }) => [styles.button, pressed && styles.pressed]}
        onPress={() => router.replace(signedInDestination(returnTo, placeId))}>
        <Text style={styles.buttonText}>{returnTo ? 'Continue' : 'Start exploring'}</Text>
      </Pressable>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#FFF' },
  content: { flexGrow: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 24, gap: 24 },
  logo: { width: 180, height: 130 },
  heading: { maxWidth: 460, width: '100%', color: '#17133D', fontSize: 36, fontWeight: '900', textAlign: 'center' },
  button: { maxWidth: 400, width: '100%', minHeight: 54, backgroundColor: '#593BFA', borderRadius: 28,
    alignItems: 'center', justifyContent: 'center', paddingHorizontal: 20, marginTop: 8 },
  buttonText: { color: '#FFF', fontSize: 16, fontWeight: '800' },
  pressed: { opacity: 0.8 },
});
