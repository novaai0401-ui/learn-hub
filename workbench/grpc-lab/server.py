"""Inventory gRPC server: all four RPC types, an interceptor, health checking and reflection.

Generate code first (from this folder):
    python -m grpc_tools.protoc -I proto --python_out=gen --pyi_out=gen --grpc_python_out=gen proto/inventory/v1/inventory.proto
Run:
    python server.py
"""
import logging
import sys
import time
from concurrent import futures
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent / "gen"))

import grpc
from grpc_health.v1 import health, health_pb2, health_pb2_grpc
from grpc_reflection.v1alpha import reflection

from inventory.v1 import inventory_pb2, inventory_pb2_grpc

ITEMS = {
    "apple": inventory_pb2.Item(sku="apple", title="Apple", stock=10),
    "apricot": inventory_pb2.Item(sku="apricot", title="Apricot", stock=4),
    "banana": inventory_pb2.Item(sku="banana", title="Banana", stock=0),
}


class LoggingInterceptor(grpc.ServerInterceptor):
    """Logs method, request id, status and duration.

    intercept_service only *resolves* the handler; to time the call itself we wrap the unary-unary behaviour.
    Streaming handlers are logged on entry only (wrapping them needs one wrapper per RPC type).
    """

    def intercept_service(self, continuation, handler_call_details):
        method = handler_call_details.method
        md = dict(handler_call_details.invocation_metadata)
        logging.info("-> %s request-id=%s", method, md.get("x-request-id", "-"))
        handler = continuation(handler_call_details)
        if handler is None or handler.unary_unary is None:
            return handler

        def timed(request, context):
            start = time.perf_counter()
            try:
                return handler.unary_unary(request, context)
            finally:
                # context.code() is None for a normal return; abort() sets it before raising
                logging.info("<- %s %s in %.2f ms", method, context.code() or grpc.StatusCode.OK,
                             (time.perf_counter() - start) * 1000)

        return grpc.unary_unary_rpc_method_handler(
            timed,
            request_deserializer=handler.request_deserializer,
            response_serializer=handler.response_serializer,
        )


class InventoryService(inventory_pb2_grpc.InventoryServiceServicer):
    def GetItem(self, request, context):
        item = ITEMS.get(request.sku)
        if item is None:
            context.abort(grpc.StatusCode.NOT_FOUND, f"item {request.sku!r} not found")
        context.set_trailing_metadata([("x-stock-source", "memory")])
        return item

    def ListItems(self, request, context):
        for sku in sorted(ITEMS):
            if not context.is_active():          # the client cancelled or the deadline passed
                return
            if sku.startswith(request.prefix):
                time.sleep(0.2)                  # pretend each item is expensive, to watch streaming
                yield ITEMS[sku]

    def UploadCounts(self, request_iterator, context):
        accepted = rejected = 0
        for delta in request_iterator:
            item = ITEMS.get(delta.sku)
            if item is None or item.stock + delta.delta < 0:
                rejected += 1
                continue
            item.stock += delta.delta
            item.update_time.GetCurrentTime()
            accepted += 1
        return inventory_pb2.UploadCountsResponse(accepted=accepted, rejected=rejected)

    def Sync(self, request_iterator, context):
        for delta in request_iterator:
            item = ITEMS.get(delta.sku)
            if item is None:
                context.abort(grpc.StatusCode.NOT_FOUND, f"item {delta.sku!r} not found")
            item.stock = max(0, item.stock + delta.delta)
            yield inventory_pb2.StockLevel(sku=item.sku, stock=item.stock)


def serve(port=50051):
    server = grpc.server(
        futures.ThreadPoolExecutor(max_workers=16),
        interceptors=[LoggingInterceptor()],
        options=[
            ("grpc.max_receive_message_length", 4 * 1024 * 1024),
            ("grpc.keepalive_time_ms", 120_000),
            ("grpc.http2.min_ping_interval_without_data_ms", 30_000),
            ("grpc.max_connection_age_ms", 600_000),
            ("grpc.max_connection_age_grace_ms", 30_000),
        ],
    )
    inventory_pb2_grpc.add_InventoryServiceServicer_to_server(InventoryService(), server)

    health_servicer = health.HealthServicer()
    health_pb2_grpc.add_HealthServicer_to_server(health_servicer, server)
    service_name = inventory_pb2.DESCRIPTOR.services_by_name["InventoryService"].full_name
    health_servicer.set("", health_pb2.HealthCheckResponse.SERVING)
    health_servicer.set(service_name, health_pb2.HealthCheckResponse.SERVING)

    reflection.enable_server_reflection((service_name, health.SERVICE_NAME, reflection.SERVICE_NAME), server)

    server.add_insecure_port(f"[::]:{port}")
    server.start()
    logging.info("listening on :%d", port)
    try:
        server.wait_for_termination()
    except KeyboardInterrupt:
        health_servicer.enter_graceful_shutdown()   # report NOT_SERVING first
        server.stop(grace=5).wait()


if __name__ == "__main__":
    logging.basicConfig(level=logging.INFO, format="%(asctime)s %(message)s")
    serve()
