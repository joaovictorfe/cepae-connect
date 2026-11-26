import React, { useState } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useAuth } from '../../hooks/useAuth';
import { HeaderBar } from '../../components/common/HeaderBar';
import { AppInput } from '../../components/common/AppInput';
import { AppButton } from '../../components/common/AppButton';
import { Theme } from '../../constants/theme';

export default function RecuperarSenhaScreen() {
  const router = useRouter();
  const { recuperarSenha } = useAuth();

  const [identificador, setIdentificador] = useState('');
  const [loading, setLoading] = useState(false);
  const [sucesso, setSucesso] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

  const handleRecuperar = async () => {
    if (!identificador.trim()) {
      setErro('Informe o seu e-mail cadastrado.');
      return;
    }

    setLoading(true);
    setErro(null);

    try {
      await recuperarSenha(identificador);
      setSucesso(true);
    } catch (err: any) {
      setErro(err?.message || 'Não foi possível processar a solicitação.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <HeaderBar
        title="Esqueci Minha Senha"
        subtitle="Recuperação de acesso por e-mail"
        onBack={() => router.back()}
      />

      <ScrollView
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
      >
        <View style={styles.card}>
          {sucesso ? (
            <View style={styles.successContainer}>
              <View style={styles.successIconCircle}>
                <Ionicons name="checkmark-circle" size={44} color="#15803D" />
              </View>
              <Text style={styles.successTitle}>E-mail Enviado!</Text>
              <Text style={styles.successDescription}>
                Enviamos um link de redefinição de senha para o seu e-mail. Verifique sua caixa de entrada e a pasta de spam.
              </Text>
              <AppButton
                title="Voltar para o Login"
                onPress={() => router.replace('/(auth)/login')}
                style={styles.actionButton}
              />
            </View>
          ) : (
            <View>
              <Text style={styles.instruction}>
                Informe o e-mail que você cadastrou na sua conta para receber o link de redefinição de senha.
              </Text>

              <View style={styles.tipBox}>
                <Ionicons name="information-circle-outline" size={20} color={Theme.colors.primary} />
                <Text style={styles.tipText}>
                  Ainda não cadastrou um e-mail no app? Volte e acesse com a matrícula e apenas o PRIMEIRO NOME do estudante em maiúsculo (mesmo em nomes compostos, ex: JOÃO).
                </Text>
              </View>

              {Boolean(erro) && (
                <View style={styles.errorAlert} accessibilityRole="alert">
                  <Ionicons name="alert-circle" size={18} color={Theme.colors.urgent} />
                  <Text style={styles.errorAlertText}>{erro}</Text>
                </View>
              )}

              <AppInput
                label="E-mail Cadastrado"
                placeholder="Digite seu e-mail"
                value={identificador}
                onChangeText={(t) => {
                  setIdentificador(t);
                  if (erro) setErro(null);
                }}
                keyboardType="email-address"
                autoCapitalize="none"
                autoCorrect={false}
                leftIcon={
                  <Ionicons name="mail-outline" size={18} color={Theme.colors.placeholder} />
                }
                helperText="Ex: seuemail@exemplo.com"
              />

              <AppButton
                title="Enviar Link de Recuperação"
                onPress={handleRecuperar}
                loading={loading}
                style={styles.actionButton}
                accessibilityLabel="Enviar solicitação de recuperação de senha"
              />
            </View>
          )}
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
  content: {
    padding: Theme.spacing.lg,
    flexGrow: 1,
    justifyContent: 'center',
  },
  card: {
    backgroundColor: Theme.colors.surface,
    borderRadius: Theme.borderRadius.xl,
    padding: Theme.spacing.xl,
    borderWidth: 1,
    borderColor: Theme.colors.borderLight,
    ...Theme.shadows.card,
  },
  instruction: {
    fontSize: Theme.typography.sizes.sm,
    color: Theme.colors.textSecondary,
    marginBottom: Theme.spacing.md,
    lineHeight: 20,
  },
  tipBox: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    backgroundColor: Theme.colors.eventBg,
    padding: Theme.spacing.md,
    borderRadius: Theme.borderRadius.md,
    marginBottom: Theme.spacing.md,
    borderWidth: 1,
    borderColor: Theme.colors.primaryTint,
  },
  tipText: {
    flex: 1,
    fontSize: Theme.typography.sizes.xs,
    color: Theme.colors.textPrimary,
    lineHeight: 17,
  },
  errorAlert: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: Theme.colors.urgentBg,
    padding: Theme.spacing.md,
    borderRadius: Theme.borderRadius.md,
    marginBottom: Theme.spacing.md,
  },
  errorAlertText: {
    flex: 1,
    color: Theme.colors.urgent,
    fontSize: Theme.typography.sizes.xs,
    fontWeight: Theme.typography.weights.medium,
  },
  actionButton: {
    marginTop: Theme.spacing.sm,
  },
  successContainer: {
    alignItems: 'center',
    paddingVertical: Theme.spacing.md,
  },
  successIconCircle: {
    width: 68,
    height: 68,
    borderRadius: 34,
    backgroundColor: '#DCFCE7',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: Theme.spacing.md,
  },
  successTitle: {
    fontSize: Theme.typography.sizes.lg,
    fontWeight: Theme.typography.weights.bold,
    color: Theme.colors.textPrimary,
    marginBottom: Theme.spacing.xs,
  },
  successDescription: {
    fontSize: Theme.typography.sizes.sm,
    color: Theme.colors.textSecondary,
    textAlign: 'center',
    lineHeight: 20,
    marginBottom: Theme.spacing.lg,
  },
});
