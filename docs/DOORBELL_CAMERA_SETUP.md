# Doorbell camera setup

Caretaker Check-in reads the doorbell camera provider's partner API at `https://api.amazonvision.com`. It uses a token you paste from the provider's developer console. The demo does not need one.

The provider publishes API and event-history documentation, plus a sample walkthrough for its developer console.

## Paste a token

1. Open the camera provider's developer console and generate an access token.
2. In this app, open Settings and paste it into Doorbell camera access token.
3. Choose Sync door and motion metadata.

The browser sends the token to `POST /api/ring/sync` on this site. The server calls the doorbell camera service and does not write the token to disk. The browser keeps it in `localStorage` so you can sync again. Clear saved data removes it.

These access tokens are short-lived, on the order of 30 minutes. When the doorbell camera service returns 401 or 403, the health row and the banner say the token expired. Generate another one. The app does not retry a 401.

## What is requested

For each device, at most five:

- `GET /v1/devices`
- `GET /v1/history/devices/{device_id}/events?event_types=ding,motion`

History pages follow `links.next` for up to three pages, and stop once events are older than the local day. `on_demand` live-view rows are ignored. Motion and doorbell rows become metadata: id, device name, type, start, end.

The role (door, kitchen, or other) is guessed from the device name. You can correct it in Settings. Door windows count the door role. Meals count the kitchen role. Wake and the morning check count any door or motion event.

## What is not requested

The client refuses paths that contain media, streaming, download, WHEP, or RTSP. There is no snapshot, clip, or livestream call. `is_third_party_reviewed` is not used, because this app does not download media.

Account email is not requested. `GET /v1/users/me` is not called.

## Empty history

A camera access token can be valid and still return no events. History is limited to the period after consent, and the developer console does not invent motion. The page says the list is empty. Switch back to the simulated feed to keep walking through the note and the check-in.

## Local override

`RING_API_BASE` can point at another host that speaks the same JSON. Leave it unset to use `https://api.amazonvision.com`.
