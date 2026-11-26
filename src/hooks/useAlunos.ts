import { useEffect, useState, useCallback } from 'react';
import { Aluno } from '../types/aluno';
import { alunosService } from '../services/alunosService';

export const useAlunos = (turmaId?: string) => {
  const [alunos, setAlunos] = useState<Aluno[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  const fetchAlunos = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const dados = await alunosService.getAlunos(turmaId);
      setAlunos(dados);
    } catch (err: any) {
      setError(err?.message || 'Erro ao carregar alunos.');
    } finally {
      setIsLoading(false);
    }
  }, [turmaId]);

  useEffect(() => {
    fetchAlunos();
  }, [fetchAlunos]);

  return {
    alunos,
    isLoading,
    error,
    refetch: fetchAlunos,
  };
};
