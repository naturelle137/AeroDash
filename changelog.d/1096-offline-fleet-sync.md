### Added

- Offline-first fleet sync (Settings, opt-in per workspace, behind `VITE_SYNC_API_URL`): versioned records with deletion markers, field-level merge of personal edits, organization-wins conflicts, schema revalidation of every sent and received record, and visible notices for conflicts and rejected records. Passenger names and costs stay on the device unless opted in; existing aircraft upload only after an explicit action.
