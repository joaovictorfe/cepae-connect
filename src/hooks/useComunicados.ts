import { useEffect, useState, useCallback } from 'react';
import { Comunicado } from '../types/comunicado';
import { comunicadosService } from '../services/comunicadosService';
import { useAuth } from './useAuth';

export const useComunicados = (turmaId?: string) => {
  const { user } = useAuth();
  const [comunicados, setComunicados] = useState<Comunicado[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  const fetchComunicados = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      if (user?.is_admin === true) {
        const dados = await comunicadosService.getAllComunicados('coordenacao');
        setComunicados(dados);
      } else {
        const turmaFiltro = turmaId || user?.turmaId;
        const dados = await comunicadosService.getComunicados(turmaFiltro);
        setComunicados(dados);
      }
    } catch (err: any) {
      setError(err?.message || 'Erro ao carregar comunicados.');
    } finally {
      setIsLoading(false);
    }
  }, [user, turmaId]);

  useEffect(() => {
    fetchComunicados();
  }, [fetchComunicados]);

  return {
    comunicados,
    isLoading,
    error,
    refetch: fetchComunicados,
  };
};
