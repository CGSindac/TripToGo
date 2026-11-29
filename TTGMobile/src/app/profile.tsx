import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import {
  ActivityIndicator, Image, KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View,
} from 'react-native';
import type { TextInputProps } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ApiError } from '../data/api';
import { accountDetails, changePassword, logout, updateProfile } from '../data/auth';
import type { Account } from '../data/auth';

const avatar = require('../../assets/images/avatar-default.png');
const C = {
  primary: '#593BFA', ink: '#17133D', muted: '#6B6788', border: '#DDD5F5', field: '#F8F6FF',
  error: '#A52749', success: '#176748',
};
const USERNAME = /^[A-Za-z0-9_.]{3,50}$/;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

type Action = 'profile' | 'password' | 'logout';
type Feedback = { action: Action; message: string; failed?: boolean };

function Field({ label, ...props }: TextInputProps & { label: string }) {
  return (
    <View style={styles.field}>
      <Text style={styles.label}>{label}</Text>
      <TextInput accessibilityLabel={label} autoCapitalize="none" autoCorrect={false}
        style={styles.input} {...props} />
    </View>
  );
}

function Button({ label, onPress, disabled, variant = 'primary' }: {
  label: string; onPress: () => void; disabled?: boolean; variant?: 'primary' | 'secondary' | 'danger';
}) {
  return (
    <Pressable accessibilityRole="button" disabled={disabled} onPress={onPress}
      style={({ pressed }) => [styles.button, styles[variant], (pressed || disabled) && styles.dim]}>
      <Text style={[styles.buttonText, variant === 'secondary' && styles.secondaryText]}>{label}</Text>
    </Pressable>
  );
}

function Message({ feedback, action }: { feedback: Feedback | null; action: Action }) {
  if (feedback?.action !== action) return null;
  return (
    <Text accessibilityRole={feedback.failed ? 'alert' : undefined} accessibilityLiveRegion="polite"
      style={feedback.failed ? styles.error : styles.success}>{feedback.message}</Text>
  );
}

export default function Profile() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const [account, setAccount] = useState<Account>();
  const [attempt, setAttempt] = useState(0);
  const [loadError, setLoadError] = useState('');
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [editingPassword, setEditingPassword] = useState(false);
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [confirmLogout, setConfirmLogout] = useState(false);
  const [busy, setBusy] = useState<Action | null>(null);
  const [feedback, setFeedback] = useState<Feedback | null>(null);
  const changed = username.trim() !== account?.username || email.trim() !== account?.email;

  useEffect(() => {
    const controller = new AbortController();
    accountDetails(controller.signal).then((result) => {
      if (controller.signal.aborted) return;
      setAccount(result);
      setUsername(result.username);
      setEmail(result.email);
    }).catch((error) => {
      if (controller.signal.aborted) return;
      if (error instanceof ApiError && error.status === 401) {
        router.replace({ pathname: '/login', params: { returnTo: 'profile' } });
      } else {
        setLoadError(error instanceof ApiError ? error.message : 'Could not load your account.');
      }
    });
    return () => controller.abort();
  }, [attempt, router]);

  const run = async (action: Action, operation: () => Promise<void>, fallback: string) => {
    if (busy) return;
    setBusy(action);
    setFeedback(null);
    try {
      await operation();
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) {
        router.replace({ pathname: '/login', params: { returnTo: 'profile' } });
      } else {
        setFeedback({ action, failed: true, message: error instanceof ApiError ? error.message : fallback });
      }
    } finally {
      setBusy(null);
    }
  };

  const save = () => {
    const cleanUsername = username.trim();
    const cleanEmail = email.trim();
    if (!USERNAME.test(cleanUsername) || !EMAIL.test(cleanEmail) || cleanEmail.length > 100) {
      setFeedback({ action: 'profile', failed: true, message: !USERNAME.test(cleanUsername)
        ? 'Use 3 to 50 letters, numbers, dots or underscores for your username.' : 'Enter a valid email address.' });
      return;
    }
    void run('profile', async () => {
      const saved = await updateProfile({ username: cleanUsername, email: cleanEmail });
      setAccount(saved);
      setUsername(saved.username);
      setEmail(saved.email);
      setFeedback({ action: 'profile', message: 'Profile updated.' });
    }, 'Could not save your profile. Please try again.');
  };

  const closePassword = () => {
    setEditingPassword(false);
    setCurrentPassword('');
    setNewPassword('');
    setConfirmPassword('');
    setFeedback(null);
  };

  const savePassword = () => {
    let message = '';
    if (!currentPassword) message = 'Enter your current password.';
    else if (newPassword.length < 8) message = 'Use at least 8 characters for your new password.';
    else if (newPassword !== confirmPassword) message = 'The new passwords must match.';
    if (message) {
      setFeedback({ action: 'password', failed: true, message });
      return;
    }
    void run('password', async () => {
      await changePassword(currentPassword, newPassword);
      closePassword();
      setFeedback({ action: 'password', message: 'Password updated.' });
    }, 'Could not change your password. Please try again.');
  };

  const closeLogout = () => {
    if (busy) return;
    setConfirmLogout(false);
    if (feedback?.action === 'logout') setFeedback(null);
  };

  const signOut = () => {
    void run('logout', async () => {
      await logout();
      setConfirmLogout(false);
      router.replace('/login');
    }, 'Could not log out. Check your connection and try again.');
  };

  return (
    <KeyboardAvoidingView style={styles.screen} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={[styles.content, {
        paddingTop: insets.top + 12, paddingBottom: insets.bottom + 24,
      }]}>
        <Pressable accessibilityRole="button" accessibilityLabel="Go back" style={styles.back} disabled={Boolean(busy)}
          onPress={() => router.canGoBack() ? router.back() : router.replace('/(tabs)/home')}>
          <Text style={styles.secondaryText}>{'‹  Back'}</Text>
        </Pressable>
        <View style={styles.header}>
          <Image source={avatar} style={styles.avatar} />
          <Text accessibilityRole="header" style={styles.title}>My account</Text>
        </View>

        {account ? (
          <>
            <View style={styles.card}>
              <Text accessibilityRole="header" style={styles.section}>Profile</Text>
              <Field label="Username" value={username} onChangeText={setUsername} editable={!busy}
                autoComplete="username" maxLength={50} />
              <Field label="Email address" value={email} onChangeText={setEmail} editable={!busy}
                autoComplete="email" keyboardType="email-address" maxLength={100} />
              <Message feedback={feedback} action="profile" />
              <Button label={busy === 'profile' ? 'Saving…' : 'Save changes'} disabled={Boolean(busy) || !changed} onPress={save} />
            </View>
            <View style={styles.card}>
              <Text accessibilityRole="header" style={styles.section}>Password</Text>
              {editingPassword ? (
                <>
                  <Field label="Current password" value={currentPassword} onChangeText={setCurrentPassword}
                    editable={!busy} autoComplete="current-password" secureTextEntry maxLength={255} />
                  <Field label="New password" value={newPassword} onChangeText={setNewPassword}
                    editable={!busy} autoComplete="new-password" secureTextEntry maxLength={255} />
                  <Field label="Confirm new password" value={confirmPassword} onChangeText={setConfirmPassword}
                    editable={!busy} autoComplete="new-password" secureTextEntry maxLength={255} />
                  <Message feedback={feedback} action="password" />
                  <Button label={busy === 'password' ? 'Updating…' : 'Update password'} disabled={Boolean(busy)} onPress={savePassword} />
                  <Button label="Cancel" variant="secondary" disabled={Boolean(busy)} onPress={closePassword} />
                </>
              ) : (
                <>
                  <Message feedback={feedback} action="password" />
                  <Button label="Change password" variant="secondary" disabled={Boolean(busy)} onPress={() => {
                    setFeedback(null);
                    setEditingPassword(true);
                  }} />
                </>
              )}
            </View>
            {account.admin && <Button label="Review place submissions" variant="secondary" disabled={Boolean(busy)}
              onPress={() => router.push('/moderation')} />}
          </>
        ) : loadError ? (
          <View style={styles.card}>
            <Text accessibilityRole="alert" style={styles.error}>{loadError}</Text>
            <Button label="Try again" variant="secondary" onPress={() => {
              setLoadError('');
              setAttempt((value) => value + 1);
            }} />
          </View>
        ) : (
          <ActivityIndicator accessibilityLabel="Loading account" color={C.primary} />
        )}

        <Button label="Log out" variant="danger" disabled={Boolean(busy)} onPress={() => setConfirmLogout(true)} />
      </ScrollView>

      <Modal visible={confirmLogout} transparent animationType="fade" onRequestClose={closeLogout}>
        <View style={styles.overlay}>
          <View style={styles.modal} accessibilityViewIsModal>
            <Text accessibilityRole="header" style={styles.section}>Log out?</Text>
            <Text style={styles.body}>You can sign back in any time.</Text>
            <Message feedback={feedback} action="logout" />
            <Button label={busy === 'logout' ? 'Logging out…' : 'Log out'} variant="danger" disabled={Boolean(busy)} onPress={signOut} />
            <Button label="Cancel" variant="secondary" disabled={Boolean(busy)} onPress={closeLogout} />
          </View>
        </View>
      </Modal>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#FFF' },
  content: { width: '100%', maxWidth: 580, alignSelf: 'center', paddingHorizontal: 24, gap: 18 },
  back: { minHeight: 44, alignSelf: 'flex-start', justifyContent: 'center', paddingRight: 16 },
  header: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  avatar: { width: 56, height: 56, borderRadius: 28 },
  title: { color: C.ink, fontSize: 32, fontWeight: '900', flexShrink: 1 },
  card: { borderWidth: 1, borderColor: C.border, borderRadius: 20, padding: 16, gap: 12 },
  section: { color: C.ink, fontSize: 20, fontWeight: '800' },
  body: { color: C.muted, fontSize: 15 },
  field: { gap: 6 },
  label: { color: C.ink, fontSize: 14, fontWeight: '700' },
  input: { minHeight: 48, color: C.ink, backgroundColor: C.field, borderColor: C.border, borderWidth: 1,
    borderRadius: 14, paddingHorizontal: 14, paddingVertical: 10, fontSize: 16 },
  button: { minHeight: 48, padding: 12, borderRadius: 24, alignItems: 'center', justifyContent: 'center' },
  buttonText: { color: '#FFF', fontSize: 15, fontWeight: '800' },
  primary: { backgroundColor: C.primary },
  secondary: { backgroundColor: C.field, borderWidth: 1, borderColor: C.border },
  secondaryText: { color: C.primary, fontSize: 15, fontWeight: '800' },
  danger: { backgroundColor: C.error },
  dim: { opacity: 0.6 },
  error: { color: C.error, fontSize: 14 },
  success: { color: C.success, fontSize: 14 },
  overlay: { flex: 1, backgroundColor: 'rgba(23,19,61,0.48)', alignItems: 'center', justifyContent: 'center', padding: 24 },
  modal: { width: '100%', maxWidth: 380, backgroundColor: '#FFF', borderRadius: 22, padding: 20, gap: 12 },
});
