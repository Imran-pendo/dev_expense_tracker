import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import {
  createAttachment,
  deleteAttachment,
  getAttachmentsByTransactionId,
} from "@/lib/db/repositories/attachments.repo";
import { trackEvent } from "@/shared/lib/analytics";
import type { Attachment } from "@/types";

export const MAX_FILE_SIZE = 5 * 1024 * 1024; // 5 MB per file
export const MAX_FILES_PER_TRANSACTION = 5;

export interface StagedFile {
  id: string;
  file: File;
}

export interface UseAttachmentsReturn {
  /** Persisted attachments (existing transaction). */
  attachments: Attachment[];
  /** Files held in memory until the transaction is created. */
  stagedFiles: StagedFile[];
  totalCount: number;
  addFiles: (files: FileList | File[]) => Promise<void>;
  removeAttachment: (id: string) => Promise<void>;
  removeStagedFile: (id: string) => void;
  /** Persist staged files once the new transaction has an id. */
  flushStaged: (transactionId: string) => Promise<void>;
  /** Drop staged files (e.g. the add dialog was cancelled). */
  reset: () => void;
  reload: () => Promise<void>;
}

interface FileValidationError {
  reason: "count" | "type" | "size";
  message: string;
}

function validateFile(file: File, currentCount: number): FileValidationError | null {
  if (currentCount >= MAX_FILES_PER_TRANSACTION) {
    return { reason: "count", message: `Maximum ${MAX_FILES_PER_TRANSACTION} attachments per transaction` };
  }
  if (!file.type.startsWith("image/") && file.type !== "application/pdf") {
    return { reason: "type", message: `${file.name}: only images and PDFs are supported` };
  }
  if (file.size > MAX_FILE_SIZE) {
    return { reason: "size", message: `${file.name}: file is larger than 5 MB` };
  }
  return null;
}

export function useAttachments(workspaceId: string, transactionId: string | null): UseAttachmentsReturn {
  const [attachments, setAttachments] = useState<Attachment[]>([]);
  const [stagedFiles, setStagedFiles] = useState<StagedFile[]>([]);

  const reload = useCallback(async () => {
    if (!transactionId) {
      setAttachments([]);
      return;
    }
    setAttachments(await getAttachmentsByTransactionId(transactionId));
  }, [transactionId]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- pre-existing data load on mount, unchanged here
    reload();
  }, [reload]);

  const totalCount = attachments.length + stagedFiles.length;

  const addFiles = useCallback(
    async (files: FileList | File[]) => {
      let count = totalCount;
      const accepted: File[] = [];
      const rejected = { count: 0, type: 0, size: 0 };
      for (const file of Array.from(files)) {
        const error = validateFile(file, count);
        if (error) {
          rejected[error.reason]++;
          toast.error(error.message);
          continue;
        }
        count++;
        accepted.push(file);
        if (transactionId) {
          await createAttachment({
            id: crypto.randomUUID(),
            workspaceId,
            transactionId,
            name: file.name,
            mimeType: file.type,
            size: file.size,
            blob: file,
            createdAt: new Date().toISOString(),
          });
        } else {
          setStagedFiles((prev) => [...prev, { id: crypto.randomUUID(), file }]);
        }
      }
      if (transactionId) await reload();

      // One event per batch of selected files, after all of them are saved or staged.
      const rejectedCount = rejected.count + rejected.type + rejected.size;
      if (accepted.length > 0 || rejectedCount > 0) {
        trackEvent("receipt_attached", {
          mimeType: [...new Set(accepted.map((file) => file.type))].join(","),
          size: accepted.reduce((sum, file) => sum + file.size, 0),
          acceptedCount: accepted.length,
          rejectedCount,
          rejectedLimitCount: rejected.count,
          rejectedTypeCount: rejected.type,
          rejectedSizeCount: rejected.size,
          isStaged: !transactionId,
        });
      }
    },
    [workspaceId, transactionId, totalCount, reload]
  );

  const removeAttachment = useCallback(
    async (id: string) => {
      await deleteAttachment(id);
      await reload();
    },
    [reload]
  );

  const removeStagedFile = useCallback((id: string) => {
    setStagedFiles((prev) => prev.filter((s) => s.id !== id));
  }, []);

  const flushStaged = useCallback(
    async (newTransactionId: string) => {
      for (const staged of stagedFiles) {
        await createAttachment({
          id: staged.id,
          workspaceId,
          transactionId: newTransactionId,
          name: staged.file.name,
          mimeType: staged.file.type,
          size: staged.file.size,
          blob: staged.file,
          createdAt: new Date().toISOString(),
        });
      }
      setStagedFiles([]);
    },
    [workspaceId, stagedFiles]
  );

  const reset = useCallback(() => setStagedFiles([]), []);

  return {
    attachments,
    stagedFiles,
    totalCount,
    addFiles,
    removeAttachment,
    removeStagedFile,
    flushStaged,
    reset,
    reload,
  };
}
