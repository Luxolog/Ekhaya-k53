# Render QA private question images

Question image uploads are available through the isolated Render QA API, but the service must have persistent private storage configured before the feature is durable.

## Configure the staging API service only

1. Attach a Render persistent disk to the QA API service. Do not use the ephemeral service filesystem for long-lived question media.
2. Set `K53_RENDER_PRIVATE_MEDIA_DIR` to the disk's mounted path (for example, `/var/data/k53-media`).
3. Restart the QA API service and check `/api/health`. The response should report `privateMediaConfigured: true`.
4. Test authenticated upload and retrieval with a non-production question before using learner assignments.

The API accepts PNG, JPEG, WebP, and GIF up to 5 MiB. It validates basic file signatures, stores media under random opaque object keys, and serves image bytes only through authenticated, database-authorized routes. Public image URLs are not accepted.

Without the environment setting, upload and image retrieval fail closed with `private_storage_not_configured`. No Render service configuration, disk, deployment, or database schema is changed by this source-code feature.
