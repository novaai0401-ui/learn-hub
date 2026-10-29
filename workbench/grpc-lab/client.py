"""Inventory gRPC client: calls all four RPC types with deadlines, metadata, a retry policy and error handling.

Run the server first, then:
    python client.py
"""
import json
import sys
import uuid
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent / "gen"))

import grpc
from grpc_health.v1 import health_pb2, health_pb2_grpc

from inventory.v1 import inventory_pb2, inventory_pb2_grpc

SERVICE_CONFIG = {
    "methodConfig": [{
        "name": [{"service": "inventory.v1.InventoryService", "method": "GetItem"}],
        "timeout": "1s",
        "retryPolicy": {
            "maxAttempts": 4,
            "initialBackoff": "0.1s",
            "maxBackoff": "1s",
            "backoffMultiplier": 2,
            "retryableStatusCodes": ["UNAVAILABLE"],
        },
    }]
}


def main(target="localhost:50051"):
    options = [("grpc.service_config", json.dumps(SERVICE_CONFIG)), ("grpc.enable_retries", 1)]
    with grpc.insecure_channel(target, options=options) as channel:
        grpc.channel_ready_future(channel).result(timeout=5)
        health = health_pb2_grpc.HealthStub(channel)
        print("health:", health.Check(health_pb2.HealthCheckRequest(service=""), timeout=1).status)

        stub = inventory_pb2_grpc.InventoryServiceStub(channel)
        md = [("x-request-id", str(uuid.uuid4()))]

        # 1. unary, reading trailing metadata
        item, call = stub.GetItem.with_call(inventory_pb2.GetItemRequest(sku="apple"), timeout=1, metadata=md)
        print("unary:", item.sku, item.stock, "trailers:", dict(call.trailing_metadata()))
        print("wire bytes of the request:", inventory_pb2.GetItemRequest(sku="apple").SerializeToString().hex(" "))

        try:
            stub.GetItem(inventory_pb2.GetItemRequest(sku="kiwi"), timeout=1)
        except grpc.RpcError as e:
            print("error:", e.code().name, e.details())

        # 2. server streaming, with a deadline that cuts the stream short
        try:
            for it in stub.ListItems(inventory_pb2.ListItemsRequest(prefix="a"), timeout=0.3):
                print("stream:", it.sku)
        except grpc.RpcError as e:
            print("stream ended:", e.code().name)

        # 3. client streaming
        deltas = [inventory_pb2.StockDelta(sku=s, delta=d) for s, d in [("apple", -3), ("banana", -1), ("apricot", 6)]]
        print("upload:", stub.UploadCounts(iter(deltas), timeout=2))

        # 4. bidirectional streaming
        for level in stub.Sync(iter(deltas), timeout=2):
            print("sync:", level.sku, level.stock)


if __name__ == "__main__":
    main(*sys.argv[1:])
