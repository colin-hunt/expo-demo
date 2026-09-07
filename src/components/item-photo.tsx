import { FieldGroup } from "@expo/ui";
import { ImageManipulator, SaveFormat } from "expo-image-manipulator";
import * as ImagePicker from "expo-image-picker";
import { useState } from "react";
import { Image, View } from "react-native";

import { useTheme } from "./theme-provider";
import { notify } from "./ui/confirm";
import { ActionRow, NativeContent, SectionNote } from "./ui/form";

/**
 * Longest edge of a stored photo, in pixels.
 *
 * Enough to fill the detail preview on a 3x screen and no more. The image is
 * held in the item row itself, so every pixel kept is weight added to the
 * database and to every JSON backup taken from it.
 */
const MAX_EDGE = 512;

/** JPEG quality for the stored photo. */
const COMPRESS = 0.6;

/** Height of the preview on the item screen. */
const PREVIEW_HEIGHT = 180;

/** Edge of the thumbnail shown beside a row in the item list. */
export const THUMB_EDGE = 40;

const PICKER_OPTIONS: ImagePicker.ImagePickerOptions = {
  mediaTypes: "images",
  // A square crop before it is ever stored: the preview and the list thumbnail
  // both fill their frame, so cropping here is what the user would get anyway.
  // Ignored on web, which has no editing UI.
  allowsEditing: true,
  aspect: [1, 1],
  quality: 1,
};

/**
 * Downscales what the picker returned and hands back a `data:` URI.
 *
 * The picker's own `uri` is not storable: on iOS and Android it points into a
 * cache directory the system may sweep, and on web it is a `blob:` URL that
 * dies with the page. Re-encoding to base64 is what makes the photo outlive
 * the session, and it keeps all three platforms on one code path.
 */
async function toStoredPhoto(asset: ImagePicker.ImagePickerAsset): Promise<string> {
  const context = ImageManipulator.manipulate(asset.uri);

  // Only ever downwards. Resizing a small photo up would cost bytes and add
  // nothing, and a zero dimension (web reports that for an image it could not
  // measure) would make the resize arithmetic divide by zero.
  const longest = Math.max(asset.width, asset.height);
  if (longest > MAX_EDGE) {
    context.resize(asset.width >= asset.height ? { width: MAX_EDGE } : { height: MAX_EDGE });
  }

  const image = await context.renderAsync();
  const result = await image.saveAsync({
    format: SaveFormat.JPEG,
    compress: COMPRESS,
    base64: true,
  });
  if (!result.base64) throw new Error("The image could not be encoded.");
  return `data:image/jpeg;base64,${result.base64}`;
}

/**
 * Picks the photo an item carries, as a whole `FieldGroup.Section`.
 *
 * `photo` is the stored `data:` URI, or null for an item without one, which
 * mirrors how the column is stored. The caller writes it on save.
 */
export function PhotoSection({
  photo,
  onPhoto,
}: {
  photo: string | null;
  onPhoto: (photo: string | null) => void;
}) {
  const { colors, radius } = useTheme();
  const [busy, setBusy] = useState(false);

  const run = async (launch: () => Promise<ImagePicker.ImagePickerResult | null>) => {
    setBusy(true);
    try {
      const result = await launch();
      if (!result || result.canceled) return;
      const asset = result.assets?.[0];
      if (!asset) return;
      onPhoto(await toStoredPhoto(asset));
    } catch (error) {
      notify(
        "Could not use that photo",
        error instanceof Error ? error.message : "Try a different one."
      );
    } finally {
      setBusy(false);
    }
  };

  const take = () =>
    run(async () => {
      // The library needs no permission — both platforms hand back a single
      // photo through a system picker the app never sees into. The camera does.
      const permission = await ImagePicker.requestCameraPermissionsAsync();
      if (!permission.granted) {
        notify("Camera access is off", "Allow camera access in Settings to photograph an item.");
        return null;
      }
      return ImagePicker.launchCameraAsync(PICKER_OPTIONS);
    });

  const choose = () => run(() => ImagePicker.launchImageLibraryAsync(PICKER_OPTIONS));

  return (
    <FieldGroup.Section title="Photo">
      {photo ? (
        <NativeContent>
          <Image
            source={{ uri: photo }}
            style={{
              width: "100%",
              height: PREVIEW_HEIGHT,
              borderRadius: radius.md,
              backgroundColor: colors.surfaceAlt,
            }}
            resizeMode="cover"
            accessibilityIgnoresInvertColors
          />
        </NativeContent>
      ) : null}

      <ActionRow
        label={photo ? "Retake Photo" : "Take Photo"}
        disabled={busy}
        onPress={take}
      />
      <ActionRow
        label={photo ? "Choose Another" : "Choose from Library"}
        disabled={busy}
        onPress={choose}
      />
      {photo ? (
        <ActionRow
          label="Remove Photo"
          disabled={busy}
          onPress={() => onPhoto(null)}
          tone={colors.danger}
        />
      ) : null}

      <FieldGroup.SectionFooter>
        <SectionNote>
          {busy
            ? "Working…"
            : `Stored in the item itself, shrunk to ${MAX_EDGE}px and re-encoded, so it travels with a JSON backup and never leaves the device.`}
        </SectionNote>
      </FieldGroup.SectionFooter>
    </FieldGroup.Section>
  );
}

/** The item's photo, sized to sit in the leading slot of a list row. */
export function ItemThumb({ photo }: { photo: string }) {
  const { colors, radius } = useTheme();

  return (
    <View
      style={{
        width: THUMB_EDGE,
        height: THUMB_EDGE,
        borderRadius: radius.sm,
        overflow: "hidden",
        backgroundColor: colors.surfaceAlt,
      }}
    >
      <Image
        source={{ uri: photo }}
        style={{ width: "100%", height: "100%" }}
        resizeMode="cover"
        accessibilityIgnoresInvertColors
      />
    </View>
  );
}
