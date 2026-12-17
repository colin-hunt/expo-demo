import { Stack, useFocusEffect, useRouter } from "expo-router";
import { useCallback, useMemo, useState } from "react";
import { Pressable, View } from "react-native";

import { useTheme } from "@/components/theme-provider";
import { confirmDestructive } from "@/components/ui/confirm";
import { EDIT_TOOLBAR_CLEARANCE, EditToolbar } from "@/components/ui/edit-toolbar";
import { EmptyState } from "@/components/ui/empty-state";
import { HeaderActions } from "@/components/ui/header-button";
import { ListScreen } from "@/components/ui/list-screen";
import { ColorDot, ROW_HEIGHT, Row, SectionHeader } from "@/components/ui/row";
import { SwipeToDelete } from "@/components/ui/swipe-to-delete";
import { Text } from "@/components/ui/text";
import { paletteColor } from "@/constants/palette";
import { ROW_INSET, SPACING } from "@/constants/theme";
import {
  deleteTag,
  deleteTags,
  listTagsWithUsage,
  setTagsArchived,
  tagUsageStats,
  tagsUsageStats,
  type TagWithUsage,
} from "@/db/queries/tags";
import { useMarkInteractive } from "@/hooks/use-mark-interactive";
import { useSelection } from "@/hooks/use-selection";

/**
 * Rows and headings share one list, so the whole screen scrolls as a single
 * virtualized run rather than a stack of separately scrolling groups.
 *
 * Edit mode and the selection ride *on the entry* rather than being read from a
 * closure inside `renderItem`. A virtualized list decides what to re-render
 * from its data, so state held outside the data never reaches rows that are
 * already mounted: turning Edit on raised the toolbar and left every row
 * looking exactly as it had.
 */
type Entry =
  | { kind: "header"; key: string; title: string; detail?: string }
  | {
      kind: "tag";
      key: string;
      tag: TagWithUsage;
      last: boolean;
      editing: boolean;
      selected: boolean;
    };

export default function TagsIndex() {
  const router = useRouter();
  const { scheme, colors } = useTheme();
  const [tags, setTags] = useState<TagWithUsage[]>([]);
  const [query, setQuery] = useState("");
  const [showArchived, setShowArchived] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const sel = useSelection<string>();

  const reload = useCallback(() => {
    listTagsWithUsage(true)
      .then(setTags)
      .finally(() => setLoaded(true));
  }, []);

  useFocusEffect(
    useCallback(() => {
      reload();
    }, [reload])
  );

  useMarkInteractive(loaded);

  // Matched on the slug as well as the display name, because the slug is what
  // the user types everywhere else in the app — in the tag picker, and when
  // creating a tag that already exists.
  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return tags.filter((t) => {
      if (!showArchived && t.archived) return false;
      if (!q) return true;
      return (
        t.display_name.toLowerCase().includes(q) ||
        t.slug.includes(q) ||
        (t.description ?? "").toLowerCase().includes(q)
      );
    });
  }, [tags, query, showArchived]);

  const entries = useMemo<Entry[]>(() => {
    const active = visible.filter((t) => !t.archived);
    const archived = visible.filter((t) => t.archived);
    const out: Entry[] = [];
    for (const [title, group] of [
      ["Tags", active],
      ["Archived", archived],
    ] as const) {
      if (group.length === 0) continue;
      // A single unsectioned run needs no heading; two do.
      if (archived.length > 0) {
        out.push({ kind: "header", key: `h-${title}`, title, detail: String(group.length) });
      }
      group.forEach((tag, i) => {
        out.push({
          kind: "tag",
          key: tag.slug,
          tag,
          last: i === group.length - 1,
          editing: sel.editing,
          selected: sel.isSelected(tag.slug),
        });
      });
    }
    return out;
  }, [visible, sel]);

  const visibleSlugs = useMemo(() => visible.map((t) => t.slug), [visible]);

  // Counts what the list shows now, so search and "Show archived" change it.
  // "Unused" matches the row subtitle: on no item and no trip.
  const summary = useMemo(() => {
    if (visible.length === 0) return null;
    const total = `${visible.length} tag${visible.length === 1 ? "" : "s"}`;
    const unused = visible.filter((t) => t.item_count === 0 && t.trip_count === 0).length;
    return unused > 0 ? `${total} · ${unused} unused` : total;
  }, [visible]);

  const removeOne = useCallback(
    async (tag: TagWithUsage) => {
      const stats = await tagUsageStats(tag.slug);
      const used = stats.items > 0 || stats.trips > 0;
      const ok = await confirmDestructive(
        `Delete "${tag.display_name}"?`,
        used
          ? `It is on ${stats.items} item${stats.items === 1 ? "" : "s"} and ${stats.trips} trip${stats.trips === 1 ? "" : "s"}, and will be removed from all of them. Archive it instead to keep it where it already is.`
          : "This cannot be undone.",
        "Delete"
      );
      if (!ok) return;
      await deleteTag(tag.slug);
      reload();
    },
    [reload]
  );

  const removeSelected = useCallback(async () => {
    const slugs = Array.from(sel.selected);
    if (!slugs.length) return;
    const stats = await tagsUsageStats(slugs);
    const used = stats.items > 0 || stats.trips > 0;
    const ok = await confirmDestructive(
      `Delete ${slugs.length} tag${slugs.length === 1 ? "" : "s"}?`,
      used
        ? `They are on ${stats.items} item${stats.items === 1 ? "" : "s"} and ${stats.trips} trip${stats.trips === 1 ? "" : "s"}, and will be removed from all of them. Archiving keeps them where they already are.`
        : "This cannot be undone.",
      "Delete"
    );
    if (!ok) return;
    await deleteTags(slugs);
    sel.stop();
    reload();
  }, [sel, reload]);

  // The non-destructive half of the advice every delete confirmation gives.
  const archiveSelected = useCallback(async () => {
    const slugs = Array.from(sel.selected);
    if (!slugs.length) return;
    await setTagsArchived(slugs, true);
    sel.stop();
    reload();
  }, [sel, reload]);

  return (
    <>
      {/* Edit on the left, add on the right — the arrangement Reminders and
          Photos use, and the one a tab root has room for since there is no
          back button competing for the left slot. */}
      <HeaderActions
        placement="left"
        actions={[
          sel.editing
            ? { label: "Done", prominent: true, onPress: sel.stop }
            : (visible.length > 0 || tags.length > 0) && { label: "Edit", onPress: sel.start },
        ]}
      />
      <HeaderActions
        placement="right"
        actions={[
          !sel.editing && {
            label: "New tag",
            icon: { ios: "plus", android: "add" },
            onPress: () => router.push("/tags/new"),
          },
        ]}
      />
      <Stack.Screen
        options={{
          // The native search bar rather than a text field drawn into the
          // content: it tucks under the large title and pins itself while
          // scrolling, the way Mail and Settings do.
          headerSearchBarOptions: {
            placeholder: "Search tags",
            onChangeText: (event) => setQuery(event.nativeEvent.text),
            hideWhenScrolling: false,
          },
        }}
      />
      <ListScreen
        data={entries}
        estimatedItemSize={ROW_HEIGHT}
        keyExtractor={(entry) => entry.key}
        extraBottomInset={sel.editing ? EDIT_TOOLBAR_CLEARANCE : 0}
        renderItem={({ item }) =>
          item.kind === "header" ? (
            <SectionHeader title={item.title} detail={item.detail} />
          ) : (
            <SwipeToDelete onDelete={() => removeOne(item.tag)} disabled={item.editing}>
              <TagRow
                tag={item.tag}
                last={item.last}
                editing={item.editing}
                selected={item.selected}
                // `item.editing`, not `sel.editing`, for the same reason the
                // flag is on the entry at all: this handler is captured when
                // the row renders, and the entry is the only thing guaranteed
                // to be current.
                onPress={() =>
                  item.editing
                    ? sel.toggle(item.tag.slug)
                    : router.push(`/tags/${item.tag.slug}`)
                }
                // Long-press to start selecting is how every native list
                // enters edit mode; the Edit button is the discoverable way in.
                onLongPress={() => {
                  if (item.editing) return;
                  sel.start();
                  sel.toggle(item.tag.slug);
                }}
                color={paletteColor(item.tag.color, scheme)}
              />
            </SwipeToDelete>
          )
        }
        ListEmptyComponent={
          loaded ? (
            query.trim() ? (
              <EmptyState title="No matches" body={`Nothing matches “${query.trim()}”.`} />
            ) : (
              <EmptyState
                emoji="🏷️"
                title="No tags yet"
                body="Tags are how a packing list builds itself. Tag your items, then tag a trip the same way."
                actionLabel="New Tag"
                onAction={() => router.push("/tags/new")}
              />
            )
          ) : null
        }
        ListFooterComponent={
          !sel.editing && (summary || tags.some((t) => t.archived)) ? (
            <View
              style={{ paddingTop: SPACING.lg, paddingHorizontal: ROW_INSET, gap: SPACING.sm }}
            >
              {summary ? (
                <Text variant="subtitle" muted>
                  {summary}
                </Text>
              ) : null}
              {tags.some((t) => t.archived) ? (
                <Pressable onPress={() => setShowArchived((v) => !v)} hitSlop={8}>
                  <Text variant="subtitle" color={colors.accent}>
                    {showArchived ? "Hide archived" : "Show archived"}
                  </Text>
                </Pressable>
              ) : null}
            </View>
          ) : null
        }
      />
      {sel.editing ? (
        <EditToolbar
          count={sel.count}
          allSelected={visibleSlugs.length > 0 && visibleSlugs.every((s) => sel.isSelected(s))}
          onSelectAll={() => sel.selectAll(visibleSlugs)}
          onArchive={archiveSelected}
          onDelete={removeSelected}
        />
      ) : null}
    </>
  );
}

function TagRow({
  tag,
  color,
  last,
  editing,
  selected,
  onPress,
  onLongPress,
}: {
  tag: TagWithUsage;
  color: string;
  last: boolean;
  editing: boolean;
  selected: boolean;
  onPress: () => void;
  onLongPress: () => void;
}) {
  // The counts are the reason to open a tag at all, so they go on the row
  // rather than being hidden one screen in.
  const usage = [
    tag.item_count > 0 ? `${tag.item_count} item${tag.item_count === 1 ? "" : "s"}` : null,
    tag.trip_count > 0 ? `${tag.trip_count} trip${tag.trip_count === 1 ? "" : "s"}` : null,
  ].filter(Boolean);
  // Implications go after the counts so a tag's effect on a trip shows
  // without opening it. A description still replaces the whole line.
  const counts = usage.length ? usage.join(" · ") : "Unused";
  const subtitle =
    tag.description?.trim() ||
    (tag.implied_names ? `${counts} · Implies ${tag.implied_names}` : counts);

  return (
    <Row
      title={tag.display_name}
      subtitle={subtitle}
      leading={<ColorDot color={color} emoji={tag.emoji} />}
      selectable={editing}
      selected={selected}
      onPress={onPress}
      onLongPress={onLongPress}
      last={last}
      dimmed={!!tag.archived}
    />
  );
}
