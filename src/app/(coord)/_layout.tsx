import React, { useEffect } from 'react';
import { Tabs, useRouter } from 'expo-router';
import { LoadingOverlay, AppTabBar } from '../../components/common';
import { useAuthStore } from '../../store/useAuthStore';

export default function CoordLayout() {
  const router = useRouter();
  const user = useAuthStore((s) => s.user);
  const isLoading = useAuthStore((s) => s.isLoading);
  const isHydrated = useAuthStore((s) => s.isHydrated);

  const isCoord = Boolean(user && user.is_admin === true);

  useEffect(() => {
    if (!isHydrated || isLoading) return;

    // RN04: Acesso restrito à Coordenação / Administrador
    if (!user) {
      router.replace('/(auth)/login');
    } else if (!isCoord) {
      router.replace('/(responsavel)');
    }
  }, [user, isCoord, isLoading, isHydrated, router]);

  if (!isHydrated || isLoading || !user || !isCoord) {
    return <LoadingOverlay message="Verificando credenciais de coordenação..." />;
  }

  return (
    <Tabs
      tabBar={(props) => <AppTabBar {...props} />}
      screenOptions={{
        headerShown: false,
      }}
    >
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
          title: 'Turmas',
        }}
      />
      <Tabs.Screen
        name="perfil"
        options={{
          title: 'Perfil',
        }}
      />

      {/* Subtelas da coordenação sem aba fixa na barra inferior */}
      <Tabs.Screen
        name="documentos"
        options={{
          href: null,
          title: 'Documentos Institucionais',
        }}
      />
      <Tabs.Screen
        name="responsaveis"
        options={{
          href: null,
          title: 'Contatos de Responsáveis',
        }}
      />
      <Tabs.Screen
        name="alunos/index"
        options={{
          href: null,
          title: 'Alunos',
        }}
      />
      <Tabs.Screen
        name="boletins/index"
        options={{
          href: null,
          title: 'Boletins',
        }}
      />
      <Tabs.Screen
        name="calendario/index"
        options={{
          href: null,
          title: 'Calendário',
        }}
      />
      <Tabs.Screen
        name="contatos/index"
        options={{
          href: null,
          title: 'Contatos Administrativos',
        }}
      />
    </Tabs>
  );
}
