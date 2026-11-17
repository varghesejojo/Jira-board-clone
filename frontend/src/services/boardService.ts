import { api } from './api';
import { Board, BoardColumn } from '../types/board';

export const boardService = {
  getBoards: async (projectId: string): Promise<Board[]> => {
    const res = await api.get<{ results?: Board[] } | Board[]>('/workflows/boards/', {
      params: { project_id: projectId },
    });
    if (Array.isArray(res.data)) {
      return res.data;
    }
    return res.data.results || [];
  },

  getBoard: async (boardId: string): Promise<Board> => {
    const res = await api.get<Board>(`/workflows/boards/${boardId}/`);
    return res.data;
  },

  createBoard: async (data: { project: string; name: string; board_type: 'KANBAN' | 'SCRUM' }): Promise<Board> => {
    const res = await api.post<Board>('/workflows/boards/', data);
    return res.data;
  },

  addColumn: async (boardId: string, data: { name: string; status_id: string; wip_limit?: number | null }): Promise<BoardColumn> => {
    const res = await api.post<BoardColumn>(`/workflows/boards/${boardId}/columns/`, data);
    return res.data;
  },

  updateColumn: async (columnId: string, data: { name?: string; wip_limit?: number | null; order_index?: number }): Promise<BoardColumn> => {
    const res = await api.patch<BoardColumn>(`/workflows/board-columns/${columnId}/`, data);
    return res.data;
  },

  deleteColumn: async (columnId: string): Promise<void> => {
    await api.delete(`/workflows/board-columns/${columnId}/`);
  },
};
