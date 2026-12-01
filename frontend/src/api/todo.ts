import { request } from './client'

export type Priority ='LOW' | 'MEDIUM' | 'HIGH'

export interface Todo {
  id: string
  title: string
  done: boolean
  dueDate: string | null
  priority: Priority
  memo: string | null
  createdAt: string
  updatedAt: string
}

export interface TodoInput {
  title: string
  dueDate: string | null
  priority: Priority
  memo: string | null
}

export const todoApi = {
  list: () => request<Todo[]>('/todos'),
  create: (input: TodoInput) =>
    request<Todo>('/todos', { method: 'POST', body: JSON.stringify(input) }),
  update: (id: string, input: TodoInput) =>
    request<Todo>(`/todos/${id}`, { method: 'PUT', body: JSON.stringify(input) }),
  toggle: (id: string) => request<Todo>(`/todos/${id}/toggle`, { method: 'PATCH' }),
  remove: (id: string) => request<void>(`/todos/${id}`, { method: 'DELETE' }),
}
