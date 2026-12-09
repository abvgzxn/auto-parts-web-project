# Wellcar CMS admin artifact

This directory is the versioned source for the static Decap CMS admin artifact.
It is intentionally outside `public/` and is not included in the Next.js export.

The `admin/` directory contains the Decap CMS 3.19.0 bundle copied from the
existing local CMS preparation flow. The bundle is served at `/admin/` on the
separate Beget document root:

```text
/home/c/cyntaxl9/admin.well-car.ru/public_html/admin
```

The OAuth runtime is not part of this artifact and must not be copied from this
directory. It remains at `/oauth/` on the same host and uses the private
`private/config.php` and `private/vendor/` paths documented in
`docs/cms-admin-publication.md`.

The config uses a file collection rather than a folder collection. The four
files are fixed: the UI cannot create entries, and the collection explicitly
sets `delete: false` to disable deletion.
Decap-side field checks mirror validator 4.0.0; the trusted validator remains
the final authority for control characters, image signatures, dimensions, and
the complete eight-image payload limit.
