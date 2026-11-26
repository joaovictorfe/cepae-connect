import React, { useEffect } from 'react';
import { Tabs, useRouter } from 'expo-router';
import { useAuthStore } from '../../store/useAuthStore';
import { LoadingOverlay, AppTabBar } from '../../components/common';

export default function ResponsavelLayout() {
  const router = useRouter();
  const user = useAuthStore((s) => s.user);
  const isLoading = useAuthStore((s) => s.isLoading);
  const isHydrated = useAuthStore((s) => s.isHydrated);

  const isCoord = Boolean(user && user.is_admin === true);

  useEffect(() => {
    if (!isHydrated || isLoading) return;

    if (!user) {
      router.replace('/(auth)/login');
    } else if (isCoord) {
      router.replace('/(coord)');
    }
  }, [user, isCoord, isLoading, isHydrated, router]);

  if (!isHydrated || isLoading || !user || isCoord) {
    return <LoadingOverlay message="Verificando acesso do responsável..." />;
  }

  return (
    <Tabs
      tabBar={(props) => <AppTabBar {...props} />}
      screenOptions={{
        headerShown: false,
      }}
    >
      {/* 4 Abas Oficiais conforme Figma Page 1 */}
      <Tabs.Screen
        name="index"
        options={{
          title: 'Início',
        }}
      />
      <Tabs.Screen
        name="comunicados"
        options={{
          title: 'Comunicados',
        }}
      />
      <Tabs.Screen
        name="turma"
        options={{
          title: 'Turma',
        }}
      />
      <Tabs.Screen
        name="perfil"
        options={{
          title: 'Perfil',
        }}
      />

      {/* Telas secundárias acessíveis via atalhos do Acesso Rápido (sem aba própria na barra) */}
      <Tabs.Screen
        name="boletim"
        options={{
          href: null,
          title: 'Boletim Escolar',
        }}
      />
      <Tabs.Screen
        name="horario"
        options={{
          href: null,
          title: 'Grade Horária',
        }}
      />
      <Tabs.Screen
        name="calendario"
        options={{
          href: null,
          title: 'Calendário Escolar',
        }}
      />
      <Tabs.Screen
        name="documentos"
        options={{
          href: null,
          title: 'Documentos',
        }}
      />
      <Tabs.Screen
        name="contatos"
        options={{
          href: null,
          title: 'Fale com a Escola',
        }}
      />
    </Tabs>
  );
}
