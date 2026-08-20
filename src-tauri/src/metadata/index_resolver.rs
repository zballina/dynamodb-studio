use super::table_metadata::TableMetadata;
use crate::domain::index::IndexMetadata;

#[derive(Debug, Clone)]
pub enum TargetIndexMatch<'a> {
    BaseTable,
    Gsi(&'a IndexMetadata),
    Lsi(&'a IndexMetadata),
    None,
}

pub struct IndexResolver;

impl IndexResolver {
    /// Resolves which table or index matches the given partition key (and optional sort key).
    pub fn resolve_target<'a>(
        metadata: &'a TableMetadata,
        pk_attr: &str,
        sk_attr: Option<&str>,
        explicit_index: Option<&str>,
    ) -> TargetIndexMatch<'a> {
        if let Some(index_name) = explicit_index {
            if let Some(gsi) = metadata.find_gsi(index_name) {
                return TargetIndexMatch::Gsi(gsi);
            }
            if let Some(lsi) = metadata.find_lsi(index_name) {
                return TargetIndexMatch::Lsi(lsi);
            }
        }

        // Check if matches Base Table
        if metadata.partition_key == pk_attr {
            if let Some(sk) = sk_attr {
                if metadata.sort_key.as_deref() == Some(sk) {
                    return TargetIndexMatch::BaseTable;
                }
            } else {
                return TargetIndexMatch::BaseTable;
            }
        }

        // Check GSIs
        for gsi in &metadata.global_secondary_indexes {
            if gsi.partition_key == pk_attr {
                if let Some(sk) = sk_attr {
                    if gsi.sort_key.as_deref() == Some(sk) {
                        return TargetIndexMatch::Gsi(gsi);
                    }
                } else {
                    return TargetIndexMatch::Gsi(gsi);
                }
            }
        }

        // Check LSIs
        if metadata.partition_key == pk_attr {
            for lsi in &metadata.local_secondary_indexes {
                if let Some(sk) = sk_attr {
                    if lsi.sort_key.as_deref() == Some(sk) {
                        return TargetIndexMatch::Lsi(lsi);
                    }
                }
            }
        }

        TargetIndexMatch::None
    }
}
