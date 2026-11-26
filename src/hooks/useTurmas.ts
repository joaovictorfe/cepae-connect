import { useEffect, useState, useCallback } from 'react';
import { Turma } from '../types/turma';
import { turmasService } from '../services/turmasService';

export const useTurmas = () => {
  const [turmas, setTurmas] = useState<Turma[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  const fetchTurmas = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const dados = await turmasService.getTurmas();
      setTurmas(dados);
    } catch (err: any) {
      setError(err?.message || 'Erro ao carregar turmas.');
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchTurmas();
  }, [fetchTurmas]);

  return {
    turmas,
    isLoading,
    error,
    refetch: fetchTurmas,
  };
};
