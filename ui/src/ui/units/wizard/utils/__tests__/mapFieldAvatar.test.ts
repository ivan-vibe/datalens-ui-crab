import {mapFieldAvatar} from '../mapFieldAvatar';

describe('mapFieldAvatar', () => {
    const avatars = [{id: 'current-avatar'}];

    it('keeps a field that points at an existing avatar', () => {
        const field = {avatar_id: 'current-avatar', guid: 'g'};
        expect(mapFieldAvatar(field, avatars)).toBe(field);
    });

    it('remaps a field whose dataset source was re-created', () => {
        const field = {avatar_id: 'removed-avatar', guid: 'g'};
        expect(mapFieldAvatar(field, avatars).avatar_id).toBe('current-avatar');
    });

    it('does nothing without avatars', () => {
        const field = {avatar_id: 'removed-avatar'};
        expect(mapFieldAvatar(field, [])).toBe(field);
    });
});
