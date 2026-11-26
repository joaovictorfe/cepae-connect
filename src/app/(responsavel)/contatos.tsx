import React, { useEffect, useState } from 'react';
import {
  FlatList,
  Linking,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useRouter } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { contatosService } from '../../services/contatosService';
import { Contato } from '../../types/contato';
import { HeaderBar } from '../../components/common/HeaderBar';
import { Card } from '../../components/Card';
import { Button } from '../../components/Button';
import { LoadingIndicator } from '../../components/LoadingIndicator';
import { EmptyState } from '../../components/EmptyState';
import { Colors } from '../../constants/colors';
import { Spacing } from '../../constants/spacing';
import { Typography } from '../../constants/typography';

export default function ContatosScreen() {
  const router = useRouter();
  const [contatos, setContatos] = useState<Contato[]>([]);
  const [loading, setLoading] = useState(true);

  const carregarContatos = async () => {
    setLoading(true);
    try {
      const dados = await contatosService.getContatos();
      setContatos(dados);
    } catch (err) {
      console.error('Erro ao carregar contatos:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    carregarContatos();
  }, []);

  const handleLigar = (telefone: string) => {
    const numeroLimpo = telefone.replace(/\D/g, '');
    Linking.openURL(`tel:${numeroLimpo}`);
  };

  const handleEmail = (email: string) => {
    Linking.openURL(`mailto:${email}`);
  };

  const handleAbrirSite = async () => {
    // RF15: Atalho para o portal institucional CEPAE/UFG
    await WebBrowser.openBrowserAsync('https://cepae.ufg.br');
  };

  return (
    <View style={styles.container}>
      <HeaderBar
        title="Canais de Atendimento"
        subtitle="Telefones, E-mails e Portal Oficial"
        onBack={() => router.back()}
      />

      <View style={styles.siteBanner}>
        <View style={styles.siteInfo}>
          <Text style={styles.siteTitle}>Portal Oficial CEPAE / UFG</Text>
          <Text style={styles.siteDesc}>Notícias, editais e informações gerais da instituição.</Text>
        </View>
        <Button
          title="Visitar Site"
          variant="secondary"
          onPress={handleAbrirSite}
          accessibilityLabel="Visitar portal oficial da escola na web"
          style={styles.siteBtn}
          textStyle={styles.siteBtnText}
        />
      </View>

      {loading ? (
        <LoadingIndicator message="Carregando contatos..." />
      ) : (
        <FlatList
          data={contatos}
          keyExtractor={(item) => item.id}
          contentContainerStyle={styles.list}
          ListEmptyComponent={
            <EmptyState
              icon="📞"
              title="Nenhum contato cadastrado"
              description="Os canais de atendimento e contatos da escola serão exibidos aqui."
            />
          }
          renderItem={({ item }) => (
            <Card style={styles.card}>
              <Text style={styles.setor}>{item.setor}</Text>
              {Boolean(item.responsavel) && (
                <Text style={styles.responsavel}>Contato: {item.responsavel}</Text>
              )}

              {Boolean(item.telefone) && (
                <View style={styles.infoBlock}>
                  <Text style={styles.label}>Telefone:</Text>
                  <Text style={styles.valor}>{item.telefone} {item.ramal ? `(Ramal: ${item.ramal})` : ''}</Text>
                </View>
              )}

              {Boolean(item.email) && (
                <View style={styles.infoBlock}>
                  <Text style={styles.label}>E-mail:</Text>
                  <Text style={styles.valor}>{item.email}</Text>
                </View>
              )}

              {Boolean(item.horarioAtendimento) && (
                <View style={styles.infoBlock}>
                  <Text style={styles.label}>Atendimento:</Text>
                  <Text style={styles.valorMuted}>{item.horarioAtendimento}</Text>
                </View>
              )}

              <View style={styles.actionsRow}>
                {Boolean(item.telefone) && (
                  <Button
                    title="📞 Ligar"
                    variant="outline"
                    onPress={() => handleLigar(item.telefone)}
                    style={styles.actionBtn}
                    textStyle={styles.actionBtnText}
                  />
                )}
                {Boolean(item.email) && (
                  <Button
                    title="✉️ Enviar E-mail"
                    variant="outline"
                    onPress={() => handleEmail(item.email)}
                    style={styles.actionBtn}
                    textStyle={styles.actionBtnText}
                  />
                )}
              </View>
            </Card>
          )}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Colors.neutral.background,
  },
  siteBanner: {
    backgroundColor: Colors.primary.main,
    padding: Spacing.md,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  siteInfo: {
    flex: 1,
    marginRight: Spacing.sm,
  },
  siteTitle: {
    fontSize: Typography.sizes.sm,
    fontWeight: Typography.weights.bold,
    color: Colors.primary.contrastText,
  },
  siteDesc: {
    fontSize: Typography.sizes.xs,
    color: Colors.neutral.divider,
    marginTop: 2,
  },
  siteBtn: {
    minHeight: 38,
    paddingHorizontal: Spacing.md,
  },
  siteBtnText: {
    fontSize: Typography.sizes.xs,
    fontWeight: Typography.weights.bold,
  },
  list: {
    padding: Spacing.md,
  },
  card: {
    marginBottom: Spacing.md,
    padding: Spacing.md,
  },
  setor: {
    fontSize: Typography.sizes.md,
    fontWeight: Typography.weights.bold,
    color: Colors.neutral.textPrimary,
    marginBottom: 2,
  },
  responsavel: {
    fontSize: Typography.sizes.xs,
    color: Colors.neutral.textSecondary,
    marginBottom: Spacing.sm,
  },
  infoBlock: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 2,
  },
  label: {
    fontSize: Typography.sizes.xs,
    fontWeight: Typography.weights.bold,
    color: Colors.neutral.textSecondary,
    minWidth: 80,
  },
  valor: {
    fontSize: Typography.sizes.sm,
    color: Colors.neutral.textPrimary,
    flex: 1,
  },
  valorMuted: {
    fontSize: Typography.sizes.xs,
    color: Colors.neutral.textMuted,
    flex: 1,
  },
  actionsRow: {
    flexDirection: 'row',
    gap: Spacing.sm,
    marginTop: Spacing.md,
    paddingTop: Spacing.sm,
    borderTopWidth: 1,
    borderTopColor: Colors.neutral.divider,
  },
  actionBtn: {
    flex: 1,
    minHeight: Spacing.minTouchTarget,
  },
  actionBtnText: {
    fontSize: Typography.sizes.xs,
    fontWeight: Typography.weights.bold,
  },
});
