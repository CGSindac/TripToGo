import { useRouter } from 'expo-router';
import { Image, Pressable, StyleSheet } from 'react-native';

import { useAccount } from '../data/auth';

const avatar = require('../../assets/images/avatar-default.png');

export default function ProfileButton() {
  const router = useRouter();
  const account = useAccount();

  return (
    <Pressable accessibilityRole="button" accessibilityLabel="Open account"
      onPress={() => router.push(account ? '/profile' : { pathname: '/login', params: { returnTo: 'profile' } })}
      style={({ pressed }) => pressed && styles.pressed}>
      <Image source={avatar} style={styles.avatar} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  avatar: { width: 44, height: 44, borderRadius: 22 },
  pressed: { opacity: 0.75 },
});
