# gRPC Lab

The browser cannot run grpcio, so the **gRPC and Protocol Buffers** track points here for real practice: an
`inventory.v1.InventoryService` with all four RPC types, a server interceptor, health checking, reflection,
keepalive and connection-age settings, and a client with deadlines, metadata and a service-config retry policy.

## Run

```bash
cd workbench/grpc-lab
python -m venv .venv && . .venv/bin/activate        # Windows: .venv\Scripts\activate
pip install -r requirements.txt
mkdir -p gen
python -m grpc_tools.protoc -I proto --python_out=gen --pyi_out=gen --grpc_python_out=gen proto/inventory/v1/inventory.proto
python server.py          # terminal 1
python client.py          # terminal 2
```

`grpc_tools.protoc` writes `gen/inventory/v1/inventory_pb2.py`; if your grpcio-tools version does not create
package folders' `__init__.py`, Python 3 namespace packages still import them.

## Things to try

* `grpcurl -plaintext localhost:50051 list` and `describe inventory.v1.InventoryService` (reflection).
* `grpcurl -plaintext -d '{"sku":"apple"}' localhost:50051 inventory.v1.InventoryService/GetItem`.
* `GRPC_VERBOSITY=debug GRPC_TRACE=http,retry python client.py` to watch frames and retries.
* Stop the server mid-way through `ListItems` and observe UNAVAILABLE; raise the `ListItems` timeout and watch all items arrive.
* Change a field number in the proto, regenerate only the client, and observe the corruption from module 5.
* Run `buf lint` and `buf breaking --against '.git#branch=main'` after adding a `buf.yaml`.
