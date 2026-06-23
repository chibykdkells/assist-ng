# Slice 12: User-Created Groups

Date: 2026-06-17

## Outcome

Every authenticated Assist NG user can now create a contribution group. The creator automatically becomes the group-level admin and is also an active group member, so they contribute and receive a payout turn like every other member in the round.

## Backend Behavior

- `POST /api/groups` is available to any authenticated user.
- Group creation still creates a `GroupMember` row for the creator with `role: "ADMIN"`.
- The group admin member remains part of active member counts, contribution cycles, payment eligibility, and payout rotation.
- Starting a group is still protected by group-level admin membership, not the user's platform role.

## Mobile Behavior

- Signed-in users now see a Create group panel.
- The mobile create flow captures group name, contribution amount, member cap, and optional admin fee amount.
- New groups default to monthly, wallet-collected, rotational, public, standard-trust groups.
- The app confirms that the creator is both the group admin and a member.

## Notes

The web app remains the denser admin operations workspace. The mobile app now supports lightweight group creation and group start controls for the selected group's admin member.
