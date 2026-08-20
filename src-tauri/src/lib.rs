pub mod application;
pub mod commands;
pub mod domain;
pub mod infrastructure;
pub mod metadata;
pub mod models;
pub mod query_parser;

use application::{
    export_service::ExportService, import_service::ImportService,
    mutation_service::MutationService, operation_registry::OperationRegistry,
    query_service::QueryService, table_service::TableService,
};
use metadata::metadata_cache::MetadataCache;
use tauri::Manager;

pub fn run() {
    tracing_subscriber::fmt()
        .with_env_filter(
            tracing_subscriber::EnvFilter::try_from_default_env()
                .unwrap_or_else(|_| "dynamodb_studio=debug,info".into()),
        )
        .init();

    let metadata_cache = MetadataCache::new();
    let operation_registry = OperationRegistry::new();
    let table_service = TableService::new(metadata_cache);
    let mutation_service = MutationService;
    let query_service = QueryService::new(table_service.clone(), operation_registry.clone());
    let export_service = ExportService::new(query_service.clone(), operation_registry.clone());
    let import_service = ImportService::new(mutation_service.clone(), operation_registry.clone());

    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_fs::init())
        .plugin(tauri_plugin_store::Builder::new().build())
        .setup(move |app| {
            app.manage(table_service);
            app.manage(mutation_service);
            app.manage(query_service);
            app.manage(export_service);
            app.manage(import_service);
            app.manage(operation_registry);
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            commands::list_profiles,
            commands::test_connection,
            commands::list_regions,
            commands::list_tables,
            commands::get_table_metadata,
            commands::refresh_table_metadata,
            commands::plan_query,
            commands::execute_query,
            commands::execute_scan,
            commands::get_item,
            commands::put_item,
            commands::update_item,
            commands::delete_item,
            commands::batch_write,
            commands::cancel_operation,
            commands::export_table,
            commands::import_file,
            commands::delete_table,
            commands::update_billing_mode,
            commands::update_warm_throughput,
            commands::update_deletion_protection,
            commands::update_time_to_live,
            commands::list_tags,
            commands::tag_resource,
            commands::untag_resource,
            commands::create_gsi,
            commands::delete_gsi,
            commands::update_gsi_capacity,
            commands::describe_continuous_backups,
            commands::update_continuous_backups,
            commands::create_backup,
            commands::list_backups,
            commands::restore_table_from_backup,
            commands::export_table_to_s3,
            commands::list_s3_exports,
            commands::update_table_stream,
            commands::enable_kinesis_streaming,
            commands::disable_kinesis_streaming,
            commands::describe_kinesis_streaming,
            commands::list_lambda_triggers,
            commands::create_lambda_trigger,
            commands::delete_lambda_trigger,
            commands::copy_table,
        ])
        .run(tauri::generate_context!())
        .expect("error while running DynamoDB Studio");
}
