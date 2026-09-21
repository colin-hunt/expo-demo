import { Platform } from "react-native";
import { File, Paths } from "expo-file-system";
import * as Sharing from "expo-sharing";
import * as DocumentPicker from "expo-document-picker";
import { exportData, importData, backupFileName, type BackupFile } from "./queries/backup";

export async function saveBackup(): Promise<{ uri?: string; downloaded?: boolean }> {
  const data = await exportData();
  const json = JSON.stringify(data, null, 2);
  const filename = backupFileName();

  if (Platform.OS === "web") {
    const blob = new Blob([json], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    return { downloaded: true };
  }

  const file = new File(Paths.cache, filename);
  if (file.exists) file.delete();
  file.create();
  // SDK 58 made `write` async. The share below hands out `file.uri`, so the
  // bytes have to be on disk before it runs.
  await file.write(json);

  if (await Sharing.isAvailableAsync()) {
    await Sharing.shareAsync(file.uri, {
      mimeType: "application/json",
      dialogTitle: "Save Baggins backup",
      UTI: "public.json",
    });
  }
  return { uri: file.uri };
}

export async function loadBackup(): Promise<BackupFile | null> {
  const res = await DocumentPicker.getDocumentAsync({
    type: ["application/json", "*/*"],
    copyToCacheDirectory: true,
    multiple: false,
  });
  if (res.canceled) return null;
  const asset = res.assets?.[0];
  if (!asset) return null;

  let json: string;
  if (Platform.OS === "web") {
    const r = await fetch(asset.uri);
    json = await r.text();
  } else {
    const file = new File(asset.uri);
    json = await file.text();
  }

  const parsed = JSON.parse(json);
  return parsed as BackupFile;
}

export async function applyBackup(data: BackupFile) {
  return importData(data);
}
