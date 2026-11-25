/**
 * Keep a chart-local field on an avatar that still exists in the dataset.
 *
 * A dataset source can be re-created (new `source_avatar` id); chart `updates` keep the old
 * id and the data-api answers `unknown source` / `FIELD.NOT_FOUND`. When the old avatar is
 * gone, fall back to the first current avatar (single-source datasets — the common case).
 */
export function mapFieldAvatar<T extends {avatar_id?: string}>(
    field: T,
    avatars: Array<{id: string}>,
): T {
    if (!avatars.length || (field.avatar_id && avatars.some((a) => a.id === field.avatar_id))) {
        return field;
    }
    return {...field, avatar_id: avatars[0].id};
}
