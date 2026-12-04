import { Stack } from 'expo-router';
import { useColorScheme } from 'react-native';
import { DarkTheme, DefaultTheme, ThemeProvider } from 'expo-router';
import { useAccount } from '../data/auth';

export const unstable_settings = {
  anchor: 'index',
};

export default function RootLayout() {
  const colorScheme = useColorScheme();
  const account = useAccount();

  return (
    <ThemeProvider value={colorScheme === 'dark' ? DarkTheme : DefaultTheme}>
      <Stack screenOptions={{ headerShown: false }}>
        <Stack.Screen name="index" />
        <Stack.Screen name="splash" />
        <Stack.Screen name="welcome" />
        <Stack.Screen name="(tabs)" />
        <Stack.Screen name="map" />
        <Stack.Protected guard={Boolean(account)}>
          <Stack.Screen name="signed-in-welcome" options={{ gestureEnabled: false }} />
          <Stack.Screen name="profile" />
        </Stack.Protected>
        <Stack.Protected guard={Boolean(account?.admin)}>
          <Stack.Screen name="admin" />
          <Stack.Screen name="moderation" />
        </Stack.Protected>
      </Stack>
    </ThemeProvider>
  );
}
