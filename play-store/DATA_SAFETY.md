# Play Console — Data safety answers (Letter Link)

Use these when filling **App content → Data safety**.

## Overview
- App collects data: **Yes** (only if user opens word meanings — word text sent to lookup APIs)
- Data is encrypted in transit: **Yes** (HTTPS)
- Users can request deletion: **Yes** — Reset Progress / uninstall (local only; no account)

## Data types

### App activity / other
- **Not collected** as analytics. No ads SDK, no Firebase Analytics in this build.

### App info and performance
- **Not collected** by us.

### Device or other IDs
- **Not collected**.

### Personal info
- **Not collected** (no name, email, or account).

### Web browsing / search-like
- If meanings are used: the **selected word string** is sent to third-party dictionary/translation endpoints. Classify as ephemeral functional lookup, not user profiling.
- Purpose: App functionality  
- Collected: Yes (when meanings used)  
- Shared: Yes with the lookup provider for that request  
- Ephemeral / processed ephemerally: Yes  
- Required vs optional: Optional (game works offline without meanings)

### Files and docs / photos
- Not collected.

## Security practices
- Data encrypted in transit: Yes (HTTPS APIs)
- Users can delete data: Yes (in-app Reset Progress)

## Kids
- Target audience: mixed / general. No ads. Follow Play Families rules only if you explicitly enroll in Designed for Families.
