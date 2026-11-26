import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useRef, useState } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AppButton } from '../../components/common/AppButton';
import { AppInput } from '../../components/common/AppInput';
import { Theme } from '../../constants/theme';
import { useAuthStore } from '../../store/useAuthStore';

export default function LoginScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const login = useAuthStore((s) => s.login);

  const [identificador, setIdentificador] = useState('');
  const [senha, setSenha] = useState('');
  const [loading, setLoading] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

  const senhaInputRef = useRef<TextInput>(null);

  const handleLogin = async () => {
    setErro(null);

    if (!identificador.trim() || !senha.trim()) {
      setErro('Por favor, preencha sua matrícula/identificador e senha.');
      return;
    }

    setLoading(true);

    try {
      // Login unificado: O direcionamento de rota é estritamente decidido pela flag is_admin
      const session = await login({
        identificador,
        senha,
      });

      const isCoord = session.is_admin === true;
      if (isCoord) {
        router.replace('/(coord)');
      } else {
        router.replace('/(responsavel)');
      }
    } catch (err: any) {
      setErro(
        err?.message || 'Falha ao autenticar. Verifique seus dados e tente novamente.'
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <ScrollView
        contentContainerStyle={[
          styles.scrollContent,
          { paddingTop: insets.top + 24, paddingBottom: insets.bottom + 24 },
        ]}
        keyboardShouldPersistTaps="handled"
      >
        {/* Brand Header */}
        <View style={styles.header}>
          <View style={styles.badgeContainer}>
            <Ionicons name="school" size={20} color={Theme.colors.primary} />
            <Text style={styles.badgeText}>CEPAE Connect</Text>
          </View>

          <Text style={styles.title}>Acesse sua conta</Text>
          <Text style={styles.subtitle}>Entre com seus dados para continuar</Text>
        </View>

        {/* Unified Login Form Card */}
        <View style={styles.formCard}>
          {Boolean(erro) && (
            <View style={styles.errorAlert} accessibilityRole="alert">
              <Ionicons
                name="alert-circle"
                size={18}
                color={Theme.colors.urgent}
                style={{ marginRight: 8 }}
              />
              <Text style={styles.errorAlertText}>{erro}</Text>
            </View>
          )}

          <AppInput
            label="Matrícula do Aluno ou E-mail"
            placeholder="Matrícula ou e-mail"
            value={identificador}
            onChangeText={(text) => {
              setIdentificador(text);
              if (erro) setErro(null);
            }}
            autoCapitalize="none"
            autoCorrect={false}
            returnKeyType="next"
            blurOnSubmit={false}
            onSubmitEditing={() => senhaInputRef.current?.focus()}
            leftIcon={
              <Ionicons
                name="person-outline"
                size={20}
                color={Theme.colors.placeholder}
              />
            }
            helperText="Matrícula do aluno (ex: 2.026.909.909) ou seu e-mail cadastrado."
          />

          <AppInput
            ref={senhaInputRef}
            label="Senha"
            placeholder="Digite sua senha"
            value={senha}
            onChangeText={(text) => {
              setSenha(text);
              if (erro) setErro(null);
            }}
            secureTextEntry
            autoCapitalize="none"
            returnKeyType="go"
            onSubmitEditing={handleLogin}
            leftIcon={
              <Ionicons
                name="lock-closed-outline"
                size={20}
                color={Theme.colors.placeholder}
              />
            }
            helperText="Sem conta ainda? Use o PRIMEIRO NOME do estudante em maiúsculo (em nomes compostos, utilize apenas o primeiro nome, ex: JOÃO)."
          />

          <View style={styles.actionContainer}>
            <AppButton
              title="Entrar"
              onPress={handleLogin}
              loading={loading}
              accessibilityLabel="Entrar no CEPAE Connect"
            />
          </View>
        </View>

        {/* Footer / Secondary Action */}
        <View style={styles.footer}>
          <Pressable
            onPress={() => router.push('/(auth)/recuperar-senha')}
            hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
            accessibilityRole="button"
            accessibilityLabel="Esqueci minha senha"
            style={styles.forgotBtn}
          >
            <Ionicons name="key-outline" size={16} color={Theme.colors.primary} />
            <Text style={styles.footerLink}>Esqueci minha senha</Text>
          </Pressable>
          <Text style={styles.footerText}>
            Caso não tenha conta com e-mail, entre com a matrícula e apenas o primeiro nome do aluno.
          </Text>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Theme.colors.background,
  },
  scrollContent: {
    flexGrow: 1,
    justifyContent: 'center',
    paddingHorizontal: Theme.spacing.xl,
  },
  header: {
    alignItems: 'center',
    marginBottom: Theme.spacing.xl,
  },
  badgeContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Theme.colors.surfaceMuted,
    paddingHorizontal: Theme.spacing.md,
    paddingVertical: 6,
    borderRadius: Theme.borderRadius.pill,
    marginBottom: Theme.spacing.md,
    gap: 6,
  },
  badgeText: {
    fontSize: Theme.typography.sizes.sm,
    fontWeight: Theme.typography.weights.bold,
    color: Theme.colors.primary,
  },
  title: {
    fontSize: Theme.typography.sizes.xxl,
    fontWeight: Theme.typography.weights.bold,
    color: Theme.colors.textPrimary,
    textAlign: 'center',
    marginBottom: 4,
  },
  subtitle: {
    fontSize: Theme.typography.sizes.sm,
    color: Theme.colors.textSecondary,
    textAlign: 'center',
  },
  formCard: {
    backgroundColor: Theme.colors.surface,
    borderRadius: Theme.borderRadius.xl,
    padding: Theme.spacing.xl,
    borderWidth: 1,
    borderColor: Theme.colors.borderLight,
    ...Theme.shadows.card,
  },
  errorAlert: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Theme.colors.urgentBg,
    padding: Theme.spacing.md,
    borderRadius: Theme.borderRadius.md,
    marginBottom: Theme.spacing.md,
  },
  errorAlertText: {
    flex: 1,
    color: Theme.colors.urgent,
    fontSize: Theme.typography.sizes.sm,
    fontWeight: Theme.typography.weights.medium,
  },
  actionContainer: {
    marginTop: Theme.spacing.sm,
  },
  footer: {
    alignItems: 'center',
    marginTop: Theme.spacing.xl,
    gap: 6,
    paddingHorizontal: Theme.spacing.sm,
  },
  forgotBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingVertical: 6,
    paddingHorizontal: 12,
    borderRadius: Theme.borderRadius.pill,
    backgroundColor: Theme.colors.eventBg,
  },
  footerText: {
    fontSize: Theme.typography.sizes.xs,
    color: Theme.colors.textSecondary,
    textAlign: 'center',
    lineHeight: 16,
  },
  footerLink: {
    fontSize: Theme.typography.sizes.sm,
    fontWeight: Theme.typography.weights.semiBold,
    color: Theme.colors.primary,
    textAlign: 'center',
  },
});
