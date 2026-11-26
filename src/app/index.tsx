import { useRouter } from 'expo-router';
import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import { LoadingOverlay } from '../components/common/LoadingOverlay';
import { Theme } from '../constants/theme';
import { useAuthStore } from '../store/useAuthStore';

export default function IndexScreen() {
  const router = useRouter();
  const user = useAuthStore((s) => s.user);
  const isLoading = useAuthStore((s) => s.isLoading);
  const isHydrated = useAuthStore((s) => s.isHydrated);
  const hasCompletedOnboarding = useAuthStore((s) => s.hasCompletedOnboarding);

  useEffect(() => {
    if (!isHydrated || isLoading) return;

    if (!user) {
      if (!hasCompletedOnboarding) {
        router.replace('/(auth)/onboarding');
      } else {
        router.replace('/(auth)/login');
      }
    } else {
      const isCoord = user.is_admin === true;
      if (isCoord) {
        router.replace('/(coord)');
      } else {
        router.replace('/(responsavel)');
      }
    }
  }, [user, isLoading, isHydrated, hasCompletedOnboarding, router]);

  return (
    <View style={styles.container}>
      <LoadingOverlay message="Iniciando CEPAE Connect..." />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Theme.colors.background,
  },
});
