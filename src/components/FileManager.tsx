// FileManager.tsx
import { useState, useEffect } from "react";
import { invoke } from "@tauri-apps/api/core";
import "./FileManager.css";

interface FileItem {
  name: string;
  path: string;
  isDirectory: boolean;
  modified: number;
}

interface FileManagerProps {
  onFileLoad?: (content: string, path: string) => void;
}

export function FileManager({ onFileLoad }: FileManagerProps) {
  const [files, setFiles] = useState<FileItem[]>([]);
  const [currentPath, setCurrentPath] = useState<string>("");
  const [selectedFile, setSelectedFile] = useState<string | null>(null);

  useEffect(() => {
    loadFiles();
  }, [currentPath]); // Add currentPath as dependency

  const loadFiles = async () => {
    try {
      const fileList = await invoke<FileItem[]>("list_files", {
        path: currentPath,
      });
      setFiles(fileList);
    } catch (error) {
      console.error("Failed to load files:", error);
    }
  };

  const handleFileClick = async (file: FileItem) => {
    if (file.isDirectory) {
      setCurrentPath(file.path);
    } else {
      setSelectedFile(file.path);
      try {
        const content = await invoke<string>("read_file", { path: file.path });
        // Pass the content to parent component
        if (onFileLoad) {
          onFileLoad(content, file.path);
        }
      } catch (error) {
        console.error("Failed to read file:", error);
      }
    }
  };

  const createNewFile = async () => {
    const fileName = `untitled-${Date.now()}.excalidraw`;
    try {
      await invoke("create_file", {
        path: `${currentPath}/${fileName}`,
      });
      await loadFiles();
    } catch (error) {
      console.error("Failed to create file:", error);
    }
  };

  return (
    <div className="file-manager">
      <div className="file-manager-toolbar">
        <button className="file-manager-btn" onClick={createNewFile}>
          <span>+</span> New
        </button>
        <button className="file-manager-btn" onClick={loadFiles}>
          ↻
        </button>
      </div>

      <div className="file-list">
        {files.map((file) => (
          <div
            key={file.path}
            className={`file-item ${selectedFile === file.path ? "selected" : ""}`}
            onClick={() => handleFileClick(file)}
          >
            <span className="file-icon">{file.isDirectory ? "📁" : "📄"}</span>
            <span className="file-name">{file.name}</span>
          </div>
        ))}
      </div>
    </div>
  );
}
