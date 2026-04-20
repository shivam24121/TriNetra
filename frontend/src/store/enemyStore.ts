import { create } from 'zustand';
import { EnemyAircraft, TrajectoryPoint } from '../types/types';

interface EnemyStore {
  enemies: Map<string, EnemyAircraft>;
  predictions: Map<string, TrajectoryPoint[]>;
  updateEnemy: (enemy: EnemyAircraft) => void;
  updatePrediction: (enemyId: string, path: TrajectoryPoint[]) => void;
  removeEnemy: (id: string) => void;
  getAllEnemies: () => EnemyAircraft[];
}

export const useEnemyStore = create<EnemyStore>((set, get) => ({
  enemies: new Map(),
  predictions: new Map(),

  updateEnemy: (enemy) => {
    const id = enemy.enemyId || enemy.id;
    set((state) => {
      const newMap = new Map(state.enemies);
      newMap.set(id, { ...enemy, id });
      return { enemies: newMap };
    });
  },

  updatePrediction: (enemyId, path) => {
    set((state) => {
      const newMap = new Map(state.predictions);
      newMap.set(enemyId, path);
      return { predictions: newMap };
    });
  },

  removeEnemy: (id) => {
    set((state) => {
      const newEnemies = new Map(state.enemies);
      const newPreds = new Map(state.predictions);
      newEnemies.delete(id);
      newPreds.delete(id);
      return { enemies: newEnemies, predictions: newPreds };
    });
  },

  getAllEnemies: () => Array.from(get().enemies.values())
}));
