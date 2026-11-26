import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  UserSession,
  LoginPayload,
  ResponsavelLoginPayload,
  CoordenacaoLoginPayload,
  RegistrarResponsavelPayload,
  VincularFilhoPayload,
} from '../types/auth';
import { authService } from '../services/authService';

export interface AuthState {
  user: UserSession | null;
  isLoading: boolean;
  isHydrated: boolean;
  hasCompletedOnboarding: boolean;
  completeOnboarding: () => void;
  login: (payload: LoginPayload) => Promise<UserSession>;
  loginResponsavel: (payload: ResponsavelLoginPayload) => Promise<void>;
  loginCoordenacao: (payload: CoordenacaoLoginPayload) => Promise<void>;
  registrarContaResponsavel: (payload: RegistrarResponsavelPayload) => Promise<UserSession>;
  vincularFilho: (payload: VincularFilhoPayload) => Promise<UserSession>;
  selecionarFilhoAtivo: (filhoIdOuMatricula: string) => Promise<UserSession>;
  logout: () => Promise<void>;
  recuperarSenha: (identificador: string) => Promise<void>;
  atualizarPerfil: (dados: { nome?: string; email?: string; telefone?: string }) => Promise<void>;
  setHydrated: (state: boolean) => void;
}

export const useAuthStore = create<AuthState>()(
  persist(
    (set, get) => ({
      user: null,
      isLoading: true,
      isHydrated: false,
      hasCompletedOnboarding: false,

      setHydrated: (state: boolean) =>
        set({ isHydrated: state, isLoading: !state }),

      completeOnboarding: () => set({ hasCompletedOnboarding: true }),

      login: async (payload: LoginPayload) => {
        set({ isLoading: true });
        try {
          const session = await authService.login(payload);
          set({ user: session, isLoading: false, hasCompletedOnboarding: true });
          return session;
        } catch (error) {
          set({ isLoading: false });
          throw error;
        }
      },

      loginResponsavel: async (payload: ResponsavelLoginPayload) => {
        set({ isLoading: true });
        try {
          const session = await authService.loginResponsavel(payload);
          set({ user: session, isLoading: false, hasCompletedOnboarding: true });
        } catch (error) {
          set({ isLoading: false });
          throw error;
        }
      },

      loginCoordenacao: async (payload: CoordenacaoLoginPayload) => {
        set({ isLoading: true });
        try {
          const session = await authService.loginCoordenacao(payload);
          set({ user: session, isLoading: false, hasCompletedOnboarding: true });
        } catch (error) {
          set({ isLoading: false });
          throw error;
        }
      },

      registrarContaResponsavel: async (payload: RegistrarResponsavelPayload) => {
        const currentUser = get().user;
        if (!currentUser) {
          throw new Error('Sessão não encontrada. Faça o acesso inicial com a matrícula do aluno.');
        }
        const novaSessao = await authService.registrarContaResponsavel(payload, currentUser);
        set({ user: novaSessao });
        return novaSessao;
      },

      vincularFilho: async (payload: VincularFilhoPayload) => {
        const currentUser = get().user;
        if (!currentUser) {
          throw new Error('Sessão não encontrada.');
        }
        const novaSessao = await authService.vincularFilho(payload, currentUser);
        set({ user: novaSessao });
        return novaSessao;
      },

      selecionarFilhoAtivo: async (filhoIdOuMatricula: string) => {
        const currentUser = get().user;
        if (!currentUser) {
          throw new Error('Sessão não encontrada.');
        }
        const novaSessao = await authService.selecionarFilhoAtivo(filhoIdOuMatricula, currentUser);
        set({ user: novaSessao });
        return novaSessao;
      },

      logout: async () => {
        set({ isLoading: true });
        try {
          await authService.logout();
          set({ user: null, isLoading: false });
        } catch (error) {
          set({ isLoading: false });
          throw error;
        }
      },

      recuperarSenha: async (identificador: string) => {
        await authService.recuperarSenha(identificador);
      },

      atualizarPerfil: async (dados: { nome?: string; email?: string; telefone?: string }) => {
        const currentUser = get().user;
        if (!currentUser) return;
        await authService.atualizarPerfil(currentUser.uid, dados);
        set({
          user: {
            ...currentUser,
            ...dados,
          },
        });
      },
    }),
    {
      name: '@cepae_connect:auth',
      storage: createJSONStorage(() => AsyncStorage),
      partialize: (state) => {
        const u = state.user;
        const devePersistir =
          Boolean(u) &&
          (u!.is_admin === true ||
            u!.isContaVinculada === true);

        return {
          user: devePersistir ? u : null,
          hasCompletedOnboarding: state.hasCompletedOnboarding,
        };
      },
      onRehydrateStorage: () => (state) => {
        state?.setHydrated(true);
      },
    }
  )
);
