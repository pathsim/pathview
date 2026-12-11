"""Block introspection: ports that are carriers are buses of their channels,
ports that depend on parameters come from the block instance."""

import sys
from pathlib import Path

from pathsim.blocks._block import Block
from pathsim.utils.carrier import Carrier, Vector

sys.path.insert(0, str(Path(__file__).parent.parent / "scripts"))
from pathview_introspect import extract_block, extract_event, has_events, instance_ports  # noqa: E402


class Heater(Block):
    """Stream in and out, heat duty as a single channel."""

    input_port_labels = {"stream": Carrier(keys=("F", "T")), "Q": 2}
    output_port_labels = {"x": Vector(2, start=3), "stream": Carrier(keys=("F", "T", "P"))}


def test_carrier_ports():
    block = extract_block(Heater)

    #ports in the order of their first channel
    assert block["inputs"] == ["stream", "Q"]
    assert block["outputs"] == ["stream", "x"]

    #carriers as buses of their channels, by key or by position for a vector
    signals = lambda *names: [{"name": n, "structure": None} for n in names]
    assert block["inputBuses"] == {"stream": signals("F", "T")}
    assert block["outputBuses"] == {"stream": signals("F", "T", "P"), "x": signals("0", "1")}


def test_plain_ports():
    class Gain(Block):
        input_port_labels = {"in": 0}
        output_port_labels = None

    block = extract_block(Gain)
    assert block["inputs"] == ["in"]
    assert block["outputs"] is None
    assert block["inputBuses"] == {}
    assert block["outputBuses"] == {}


def test_module():
    """The library groups blocks by the module that defines them."""
    assert extract_block(Heater)["module"] == __name__


def test_event_module_and_icon():
    """Events are grouped like blocks and carry their icon, None without one."""
    from pathsim.events import ZeroCrossing

    class Threshold(ZeroCrossing):
        pass

    event = extract_event(Threshold)
    assert event["module"] == __name__
    assert event["icon"] is None


# ports that depend on parameters ======================================================

class _ClassOrInstance:
    """info() on the class and on an instance, as pathsim's Block reports it."""

    def __init__(self, func):
        self.func = func

    def __get__(self, obj, cls=None):
        return self.func.__get__(cls if obj is None else obj)


class Fan:
    """One output per weight, like pathsim's Splitter."""

    input_port_labels = {"in": 0}
    output_port_labels = None
    port_parameters = ("weights",)

    def __init__(self, weights=(1.0, 1.0)):
        self.output_port_labels = {f"out_{i}": i for i in range(len(weights))}

    @_ClassOrInstance
    def info(self):
        return {
            "description": "Fan out.",
            "input_port_labels": self.input_port_labels,
            "output_port_labels": self.output_port_labels,
            "port_parameters": self.port_parameters,
            "parameters": {"weights": {"default": (1.0, 1.0)}},
        }


def test_ports_from_parameters():
    #the type starts with the ports of the default parameters
    block = extract_block(Fan)
    assert block["portParameters"] == ["weights"]
    assert block["outputs"] == ["out_0", "out_1"]

    #an instance reports its own ports
    assert instance_ports(Fan((0.2, 0.3, 0.5)))["outputs"] == ["out_0", "out_1", "out_2"]


def test_ports_of_instances_unknown():
    #a pathsim whose info() does not report instances: no instance ports
    class Old(Fan):
        info = classmethod(lambda cls: {"input_port_labels": cls.input_port_labels, "output_port_labels": None})

    assert instance_ports(Old()) is None
    assert extract_block(Heater)["portParameters"] == []


def test_has_events():
    """Blocks with internal events, such as discrete blocks, are drawn in their own shape."""
    from pathsim.blocks import Amplifier, SampleHold, StepSource

    assert has_events(SampleHold)
    assert has_events(StepSource)
    assert not has_events(Amplifier)
    assert extract_block(SampleHold)["hasEvents"]


# parameters with a fixed set of values ================================================

def test_literal_options():
    """A parameter annotated with `typing.Literal` offers its values as Python
    expressions, which the editor writes verbatim into the generated code."""
    from typing import Literal

    class Limiter(Block):
        def __init__(self, mode: Literal["warn", "raise", "clamp"] = "warn", order: Literal[1, 2] = 1, gain: float = 1.0):
            super().__init__()

    params = {p["name"]: p for p in extract_block(Limiter)["params"]}
    assert params["mode"]["options"] == ['"warn"', '"raise"', '"clamp"']
    assert params["order"]["options"] == ["1", "2"]
    assert "options" not in params["gain"]

    #the default is one of the options, so the dropdown shows it
    assert params["mode"]["default"] in params["mode"]["options"]
    assert [eval(option) for option in params["mode"]["options"]] == ["warn", "raise", "clamp"]


def test_literal_options_without_info():
    """Blocks without `info()` get their options from the signature as well."""
    from typing import Literal

    class Plain:
        input_port_labels = {"in": 0}
        output_port_labels = {"out": 0}

        def __init__(self, phase: Literal["vapor", "liquid"] = "vapor"):
            pass

    (param,) = extract_block(Plain)["params"]
    assert param["options"] == ['"vapor"', '"liquid"']

