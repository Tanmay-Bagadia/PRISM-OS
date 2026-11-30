import React from 'react';
import type { ScenarioFile } from '../types/prism';
import { X, FileText, Lock, Check } from 'lucide-react';
import { ModalShell } from './ui/ModalShell';

interface FileEditorModalProps {
  isOpen: boolean;
  file: ScenarioFile | null;
  onClose: () => void;
  onSaveContent: (fileId: string, newContent: string) => void;
}

export const FileEditorModal: React.FC<FileEditorModalProps> = ({
  isOpen,
  file,
  onClose,
  onSaveContent,
}) => {
  const [content, setContent] = React.useState('');
  const [savedToast, setSavedToast] = React.useState(false);

  React.useEffect(() => {
    if (file) {
      setContent(file.content);
    }
  }, [file]);

  const handleSave = () => {
    if (!file) return;
    onSaveContent(file.id, content);
    setSavedToast(true);
    setTimeout(() => {
      setSavedToast(false);
      onClose();
    }, 600);
  };

  const fileSizeBytes = new TextEncoder().encode(content).length;
  const fileSizeKB = (fileSizeBytes / 1024).toFixed(1);

  return (
    <ModalShell
      isOpen={isOpen && Boolean(file)}
      onClose={onClose}
      labelledBy="file-editor-title"
      panelClassName="max-h-[85vh] animate-in fade-in zoom-in-95 duration-200"
    >
      {file && (
        <>
          {/* Header */}
          <div className="p-5 border-b border-[#F0EFEA] dark:border-slate-800 flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-lg bg-[#F7F7F5] dark:bg-slate-800 border border-[#E6E5E0] dark:border-slate-700 text-[#18181B] dark:text-slate-100 flex items-center justify-center">
                <FileText className="w-4 h-4 text-[#15803D] dark:text-emerald-400" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <h3 id="file-editor-title" className="text-sm font-semibold text-[#18181B] dark:text-slate-100">
                    {file.name}
                  </h3>
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-mono bg-[#ECFDF5] dark:bg-emerald-950/50 text-[#15803D] dark:text-emerald-400 border border-[#A7F3D0] dark:border-emerald-800/70">
                    Local Vault Lock
                  </span>
                </div>
                <p className="text-xs text-[#6B7280] dark:text-slate-400 mt-0.5">{file.description}</p>
              </div>
            </div>
            <button
              onClick={onClose}
              aria-label="Close file editor"
              className="w-8 h-8 rounded-lg hover:bg-[#F4F4F5] dark:hover:bg-slate-800 text-[#6B7280] dark:text-slate-400 hover:text-[#18181B] dark:hover:text-slate-100 flex items-center justify-center transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Textarea Editor */}
          <div className="p-5 flex-1 flex flex-col min-h-[300px] overflow-hidden bg-[#FAFAF9] dark:bg-slate-950/80">
            <div className="flex items-center justify-between text-xs font-mono text-[#6B7280] dark:text-slate-400 mb-2">
              <span className="flex items-center gap-1.5">
                <Lock className="w-3 h-3 text-[#15803D] dark:text-emerald-400" />
                <span>Editing Confidential File Directly in Memory</span>
              </span>
              <span className="tabular-nums">{fileSizeKB} KB ({fileSizeBytes} bytes)</span>
            </div>
            <textarea
              value={content}
              onChange={(e) => setContent(e.target.value)}
              placeholder="Confidential file content..."
              className="flex-1 w-full p-4 bg-white dark:bg-slate-950 rounded-xl border border-[#E6E5E0] dark:border-slate-700 font-mono text-xs leading-relaxed text-[#18181B] dark:text-slate-100 dark:placeholder:text-slate-500 resize-none focus:outline-none focus:border-[#18181B] dark:focus:border-emerald-500 focus:ring-2 focus:ring-[#18181B]/5 dark:focus:ring-emerald-500/20 transition-all"
              spellCheck={false}
            />
          </div>

          {/* Footer */}
          <div className="p-4 px-5 border-t border-[#F0EFEA] dark:border-slate-800 bg-white dark:bg-slate-900 flex items-center justify-between">
            <span className="text-xs text-[#6B7280] dark:text-slate-400">
              Changes are saved to browser local state for live analysis.
            </span>
            <div className="flex items-center gap-2">
              <button
                onClick={onClose}
                className="px-3.5 py-1.5 text-xs font-medium text-[#4B5563] dark:text-slate-300 hover:text-[#18181B] dark:hover:text-slate-100 rounded-lg transition-colors"
              >
                Cancel
              </button>
              <button
                onClick={handleSave}
                className="px-4 py-1.5 bg-[#18181B] hover:bg-[#27272A] dark:bg-emerald-600 dark:hover:bg-emerald-500 text-white rounded-lg text-xs font-medium shadow-sm active:scale-[0.98] transition-all flex items-center gap-1.5"
              >
                {savedToast ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-[#15803D] dark:text-white" />
                    <span>Saved!</span>
                  </>
                ) : (
                  <span>Save Changes</span>
                )}
              </button>
            </div>
          </div>
        </>
      )}
    </ModalShell>
  );
};

export default FileEditorModal;
