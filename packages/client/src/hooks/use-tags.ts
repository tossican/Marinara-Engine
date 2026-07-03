// ──────────────────────────────────────────────
// React Query: Tag Manager hooks
// ──────────────────────────────────────────────
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { api } from "../lib/api-client";
import { characterKeys } from "./use-characters";
import { lorebookKeys } from "./use-lorebooks";
import type {
  TagCategory,
  TagDefinition,
  TagFolder,
  TagAssignment,
  CreateTagDefinitionInput,
  UpdateTagDefinitionInput,
  CreateTagFolderInput,
  UpdateTagFolderInput,
  MergeTagInput,
  MergeTagResult,
  DeleteTagResult,
  TagDefinitionWithRelations,
} from "@marinara-engine/shared";

export const tagKeys = {
  all: ["tags"] as const,
  definitions: () => [...tagKeys.all, "definitions"] as const,
  definitionsByCategory: (cat: TagCategory) => [...tagKeys.all, "definitions", cat] as const,
  definition: (id: string) => [...tagKeys.all, "definition", id] as const,
  definitionWithRelations: (id: string) => [...tagKeys.all, "definition", id, "relations"] as const,
  folders: () => [...tagKeys.all, "folders"] as const,
  foldersByCategory: (cat: TagCategory) => [...tagKeys.all, "folders", cat] as const,
  assignments: () => [...tagKeys.all, "assignments"] as const,
  assignmentsByTag: (tagId: string) => [...tagKeys.all, "assignments", "tag", tagId] as const,
  assignmentsByItem: (itemType: string, itemId: string) =>
    [...tagKeys.all, "assignments", "item", itemType, itemId] as const,
  ignored: (cat?: TagCategory) => [...tagKeys.all, "ignored", cat ?? "all"] as const,
};

// ═══════════════════════════════════════════════
// Tag Definitions
// ═══════════════════════════════════════════════

export function useTagDefinitions(category?: TagCategory) {
  return useQuery({
    queryKey: category ? tagKeys.definitionsByCategory(category) : tagKeys.definitions(),
    queryFn: () =>
      api.get<TagDefinition[]>(
        category ? `/tags/definitions?category=${category}` : "/tags/definitions",
      ),
    staleTime: 30_000,
  });
}

export function useTagDefinition(id: string | null) {
  return useQuery({
    queryKey: tagKeys.definition(id ?? ""),
    queryFn: () => api.get<TagDefinition>(`/tags/definitions/${id}`),
    enabled: !!id,
    staleTime: 30_000,
  });
}

export function useTagDefinitionWithRelations(id: string | null) {
  return useQuery({
    queryKey: tagKeys.definitionWithRelations(id ?? ""),
    queryFn: () => api.get<TagDefinitionWithRelations>(`/tags/definitions/${id}/relations`),
    enabled: !!id,
    staleTime: 30_000,
  });
}

export function useCreateTagDefinition() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (data: CreateTagDefinitionInput) =>
      api.post<TagDefinition>("/tags/definitions", data),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: tagKeys.definitions() });
      qc.invalidateQueries({ queryKey: tagKeys.folders() });
    },
  });
}

export function useUpdateTagDefinition() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, ...data }: { id: string } & UpdateTagDefinitionInput) =>
      api.patch<TagDefinition>(`/tags/definitions/${id}`, data),
    onSuccess: (_data, vars) => {
      qc.invalidateQueries({ queryKey: tagKeys.definitions() });
      qc.invalidateQueries({ queryKey: tagKeys.definition(vars.id) });
      qc.invalidateQueries({ queryKey: tagKeys.definitionWithRelations(vars.id) });
      qc.invalidateQueries({ queryKey: characterKeys.all });
      qc.invalidateQueries({ queryKey: lorebookKeys.all });
      qc.invalidateQueries({ queryKey: characterKeys.personas });
    },
  });
}

export function useDeleteTagDefinition() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, addToIgnoreList }: { id: string; addToIgnoreList?: boolean }) =>
      api.delete<DeleteTagResult>(
        `/tags/definitions/${id}?addToIgnoreList=${addToIgnoreList ?? false}`,
      ),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: tagKeys.all });
      qc.invalidateQueries({ queryKey: characterKeys.all });
      qc.invalidateQueries({ queryKey: lorebookKeys.all });
      qc.invalidateQueries({ queryKey: characterKeys.personas });
    },
  });
}

export function useMergeTag() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (data: MergeTagInput) => api.post<MergeTagResult>("/tags/merge", data),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: tagKeys.all });
      qc.invalidateQueries({ queryKey: characterKeys.all });
      qc.invalidateQueries({ queryKey: lorebookKeys.all });
      qc.invalidateQueries({ queryKey: characterKeys.personas });
    },
  });
}

// ═══════════════════════════════════════════════
// Tag Folders
// ═══════════════════════════════════════════════

export function useTagFolders(category?: TagCategory) {
  return useQuery({
    queryKey: category ? tagKeys.foldersByCategory(category) : tagKeys.folders(),
    queryFn: () =>
      api.get<TagFolder[]>(
        category ? `/tags/folders?category=${category}` : "/tags/folders",
      ),
    staleTime: 30_000,
  });
}

export function useCreateTagFolder() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (data: CreateTagFolderInput) =>
      api.post<TagFolder>("/tags/folders", data),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: tagKeys.folders() });
    },
  });
}

export function useUpdateTagFolder() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, ...data }: { id: string } & UpdateTagFolderInput) =>
      api.patch<TagFolder>(`/tags/folders/${id}`, data),
    onSuccess: (_data, vars) => {
      qc.invalidateQueries({ queryKey: tagKeys.folders() });
      qc.invalidateQueries({ queryKey: tagKeys.definitions() });
    },
  });
}

export function useDeleteTagFolder() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, moveToParentId }: { id: string; moveToParentId?: string | null }) =>
      api.delete<{ id: string }>(`/tags/folders/${id}`),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: tagKeys.folders() });
      qc.invalidateQueries({ queryKey: tagKeys.definitions() });
    },
  });
}

// ═══════════════════════════════════════════════
// Tag Assignments
// ═══════════════════════════════════════════════

export function useTagAssignmentsByItem(itemType: string, itemId: string | null) {
  return useQuery({
    queryKey: tagKeys.assignmentsByItem(itemType, itemId ?? ""),
    queryFn: () =>
      api.get<TagAssignment[]>(
        `/tags/assignments?itemType=${itemType}&itemId=${itemId}`,
      ),
    enabled: !!itemId,
    staleTime: 30_000,
  });
}

export function useAssignTag() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (data: { tagId: string; itemType: string; itemId: string }) =>
      api.post<TagAssignment>("/tags/assignments", data),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: tagKeys.assignments() });
      qc.invalidateQueries({ queryKey: tagKeys.definitions() });
      qc.invalidateQueries({ queryKey: characterKeys.all });
      qc.invalidateQueries({ queryKey: lorebookKeys.all });
      qc.invalidateQueries({ queryKey: characterKeys.personas });
    },
  });
}

export function useUnassignTag() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (data: { tagId: string; itemType: string; itemId: string }) =>
      api.delete<{ success: boolean }>(
        `/tags/assignments?tagId=${data.tagId}&itemType=${data.itemType}&itemId=${data.itemId}`,
      ),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: tagKeys.assignments() });
      qc.invalidateQueries({ queryKey: tagKeys.definitions() });
      qc.invalidateQueries({ queryKey: characterKeys.all });
      qc.invalidateQueries({ queryKey: lorebookKeys.all });
      qc.invalidateQueries({ queryKey: characterKeys.personas });
    },
  });
}

// ═══════════════════════════════════════════════
// Ignored on Import
// ═══════════════════════════════════════════════

export function useIgnoredTags(category?: TagCategory) {
  return useQuery({
    queryKey: tagKeys.ignored(category),
    queryFn: () =>
      api.get<TagDefinition[]>(
        category
          ? `/tags/ignored?category=${category}`
          : "/tags/ignored",
      ),
    staleTime: 30_000,
  });
}

export function useToggleIgnoreTag() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, ignored }: { id: string; ignored: boolean }) =>
      api.post<TagDefinition>(`/tags/definitions/${id}/ignore`, { ignored }),
    onSuccess: (_data, vars) => {
      qc.invalidateQueries({ queryKey: tagKeys.definitions() });
      qc.invalidateQueries({ queryKey: tagKeys.definition(vars.id) });
      qc.invalidateQueries({ queryKey: tagKeys.ignored() });
    },
  });
}

// ═══════════════════════════════════════════════
// Migration
// ═══════════════════════════════════════════════

// ═══════════════════════════════════════════════
// Reorder
// ═══════════════════════════════════════════════

export function useReorderTagDefinitions() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (orderedIds: string[]) =>
      api.post("/tags/definitions/reorder", { orderedIds }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: tagKeys.definitions() });
    },
  });
}

export function useReorderTagFolders() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (orderedIds: string[]) =>
      api.post("/tags/folders/reorder", { orderedIds }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: tagKeys.folders() });
    },
  });
}

export function useMigrationStatus() {
  return useQuery({
    queryKey: ["tags", "migration-status"],
    queryFn: () =>
      api.get<{ completed: boolean; timestamp: string | null }>(
        "/tags/migration-status",
      ),
    staleTime: 10_000,
  });
}

export function useMigrateTags() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (opts?: { force?: boolean }) =>
      api.post<{ migratedCount: number }>(
        opts?.force ? "/tags/migrate?force=true" : "/tags/migrate",
        {},
      ),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["tags", "migration-status"] });
      qc.invalidateQueries({ queryKey: tagKeys.definitions() });
      qc.invalidateQueries({ queryKey: tagKeys.folders() });
    },
  });
}
