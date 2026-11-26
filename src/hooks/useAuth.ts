import { useAuthStore } from '../store/useAuthStore';

/**
 * Hook customizado para acesso ao estado e às ações de autenticação via Zustand
 */
export const useAuth = () => {
  return useAuthStore();
};
