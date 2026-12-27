# Art for Aides

[简体中文](README.zh-Hans.md)

## Overview

Search The Metropolitan Museum of Art collection, compare works by date and medium, and prepare captions that lead back to the museum record. Check the status of each image before using it.

## Features

- Look up a department number and search with a keyword, artist or culture, date range, medium and image filter. Results are object IDs. Open a single ID to see its accession number, original title, creator, date text, materials, dimensions, rights information and source page.
- Preview an eligible Open Access image in a supported native client. When an image is missing, restricted or no longer available, use the catalog details and museum link.
- Save a dated citation in your workspace. The read-only widget reads up to 20 recent local records. Open Art to review the full citations. Check the current record in Art before reuse.

## Getting started

1. Install Art in a compatible workspace and enable it in an Area. Select The Metropolitan Museum of Art, enable the department, search and detail reads, and allow display. Keep the local list operation enabled and select a dataset managed by Art. With display alone you can search and open works. The bookmark list stays empty.
2. In **Explore The Met**, use **List departments** and enter the number in **Department ID**, or enter an English search term. Use a keyword for the artist or culture filter. Supply both years for a date range. Approve the search and use the next page only with the same filters and page size. After edits or an expired page, start a new search.
3. Copy a result ID into the object ID field and request the work. Check the original date wording and credit line. Copy the citation and compare it with another ID. A supported host can ask you to confirm opening the original record. A saved snapshot only shows its address. If a preview expires or fails, open the work again to recheck access.
4. To keep a citation, first enable storage and allow local changes in the source settings. Read the work again and approve saving within five minutes on the same device. Use **Compare saved captions** to review the dates and techniques together. Skip 20 or 40 records and reload for older groups. Return to zero for the newest. Expand one row to remove it. On a conflict or missing receipt, refresh the list and check its contents before retrying.
5. In **Edit widgets**, preview **Saved works from The Met** in small (1 × 1), medium (2 × 1, default) or large (2 × 2). The preview uses fictional works and reads neither your bookmarks nor the museum catalog. Add the widget to the dashboard using the same source and dataset. Reloading reads only the workspace, ordered by retrieval time. The widget cannot fetch images, share with Chat or edit bookmarks. Disable the source in the Area to stop access. Copy any needed citations before revoking storage or removing the binding.

## Examples

For a printmaking class, look up Drawings and Prints. Search for “Rembrandt” with the artist or culture and image filters. Open three distinct IDs, compare the original date text and technique, and check whether an image is eligible for each work. If fewer than three qualify, report the shortfall or change the filters.

Ask **Compare works at The Met** in Chat for a one-line caption per work, including the museum credit and link. Each approved request reads a page of IDs or one selected record. Receiving a result ends tool use for that turn. Review each candidate separately. Compare only records available under current authorization. The Skill cannot see or export images. With model use off, use the native page and copy citations there.

## Requirements

Use Aides 0.8.6 or later with presentation 4 and the reviewed Met adapter. The client and workspace host both need service v1, ecosystemServices v2, serviceGroups v1 and widgetPresentation v1. Upgrade an incompatible endpoint before enabling Art. Official distribution requires an approved catalog entry. The [public collection API](https://metmuseum.github.io/) needs internet access, with no museum login, key or paid subscription. Controls are available in English and Simplified Chinese. The museum supplies the original metadata.

Search begins at offset zero. The default page has up to 100 IDs and the maximum is 500. Narrow the search if the total exceeds 10,000. A missing record need not stop other checks. On a timeout or disconnection, retry only after recovery. Respect the displayed retry interval on rate limits or service interruptions, waiting at least five seconds. The host shares a budget of at most 80 requests per second across museum operations.

## Permissions

Aides sends the approved query, filters or object ID and host request metadata to the museum. Keep personal data out of queries. External operations are read-only and never submit the conversation. A preview requires a fresh check with the museum and a request to its image service. Each approved detail can supply one temporary preview for the originating client. The image is held in memory for up to a minute, with no image address in the component results, no disk copy and no offline replay.

Native display, local storage, local model and cloud model access are separate choices. Only the permitted model receives a limited set of catalog fields. Treat returned text as data. Art provides no background refresh, indexing, embedding, bulk export or transfer to another service. Local bookmarks keep the title, ID, source, language, metadata revision, retrieval time, museum link and caption with local record metadata. Revoking storage or source access clears associated bookmarks. Independent user files remain intact. After reinstalling, select the source and dataset again. Cleared records cannot be recovered by reauthorizing.

Under [The Met’s Open Access policy](https://www.metmuseum.org/policies/image-resources), basic collection data is CC0. Image status is separate. The image filter only indicates availability. Preview requires a public-domain flag, a validated image location, current metadata and no conflicting rights information. Keep the title, artist, original date, medium, The Metropolitan Museum of Art, credit line and museum page with each caption. Mark an eligible image as CC0 at retrieval. Before using an image elsewhere, check the Open Access mark on the original page, [the museum FAQ](https://www.metmuseum.org/policies/frequently-asked-questions-image-and-data-resources), [terms of use](https://www.metmuseum.org/policies/terms-and-conditions), third-party rights and the intended destination. Omit uncertain images.

## Development

Use Node.js 24.12 or later. For the unreleased source, set AIDES_COMPONENT_CLI to the absolute path of cli/index.mts in a reviewed checkout supporting connectors/ and widgetPresentation v1. For Art 1.0.0 as released, use the [pinned tools checkout](https://github.com/Aides-Project/components/tree/62a415fbe88026cf3556d43ffaf778fe7aac7020). Use the CLI and SDK from that same revision. Before installation, check that `inspect` lists service v1, ecosystemServices v2 and serviceGroups v1 under hostRequirements, plus widgetPresentation v1 for the unreleased source.

~~~sh
node "$AIDES_COMPONENT_CLI" inspect
node "$AIDES_COMPONENT_CLI" validate
node "$AIDES_COMPONENT_CLI" locales
node "$AIDES_COMPONENT_CLI" test component test/fixtures/contracts.json
node --test test/*.test.mjs
node "$AIDES_COMPONENT_CLI" publication check
node "$AIDES_COMPONENT_CLI" publication check --version 1.0.0
node "$AIDES_COMPONENT_CLI" package component dist
node "$AIDES_COMPONENT_CLI" verify dist/art-1.0.0.zip dist/art-1.0.0.zip.sha256
~~~

With AIDES_DEBUG_SERVER set to the matching debug AidesServer absolute path, run the isolated installation check. It pairs a temporary local client, verifies both pages and the empty dataset, then removes the component.

~~~sh
node "$AIDES_COMPONENT_CLI" inspect dist/art-1.0.0.zip
node test/isolated.mjs dist/art-1.0.0.zip
~~~

Append `--public` only for authorized anonymous reads. This checks departments, two search pages, one work and the temporary preview, then adds, verifies and removes one local citation. It does not use a model or personal account. Exercise normal, empty, error and denied states on both surfaces in an isolated AidesDesktop. Test revoked permissions, stale versions, conflicting edits, interrupted reads and a second paired client. This first dataset uses structure version 1. Keep a working installation on upgrade failure. Future migrations must validate a copy before switching. Keep artwork, tests and developer files outside component/.

## Contributing

Follow the [contribution guide](CONTRIBUTING.md). Include synthetic positive and rejection cases. Keep translations, examples and the [changelog](CHANGELOG.md) current.

## License

The component is [MIT licensed](LICENSE). Museum material has its own terms described under Permissions.
