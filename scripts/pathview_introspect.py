"""
Shared block/event introspection used by both:

  - scripts/extract.py at build time (for built-in pathsim blocks)
  - src/lib/toolbox/python.ts at runtime (for user-installed toolboxes,
    inlined into Pyodide via Vite's ?raw import)

Single source of truth for: RST-docstring parsing, parameter type inference,
default-value formatting, block/event class detection, and the canonical
extracted-metadata dict shape consumed by the TypeScript registry layer.
"""

import inspect
import json
import re
import typing

# RST->HTML of docstrings, shared with the PathSim documentation (docstring_html.py).
# python.ts registers that file as the module docstring_html before inlining this one.
from docstring_html import rst_to_html


def first_line(docstring):
    """First sentence of a docstring (used as the short description)."""
    if not docstring:
        return ""
    for line in docstring.strip().split("\n"):
        s = line.strip()
        if not s:
            continue
        if ". " in s:
            return s.split(". ")[0] + "."
        return s
    return ""


def param_desc(docstring, name):
    """Extract the description of parameter `name` from an RST docstring,
    the indented lines below its `name : type` line (or `a, name : type`
    for parameters documented together)."""
    if not docstring:
        return ""
    pattern = (
        r"^[ \t]*(?:\w+\s*,\s*)*" + re.escape(name)
        + r"\s*:\s*[^\n]*\n\s+(.+?)(?=\n\s*\w+\s*:|\n\n|\Z)"
    )
    m = re.search(pattern, docstring, re.DOTALL | re.MULTILINE)
    if m:
        return re.sub(r"\s+", " ", m.group(1).strip())
    return ""


# --- Parameter helpers ----------------------------------------------------


def infer_type(value, name=""):
    """Infer the param type for a default value, matching ParamType in TS."""
    if name and (name.startswith("func_") or name.startswith("func")):
        return "callable"
    if callable(value) and not isinstance(value, type):
        return "callable"
    if isinstance(value, bool):
        return "boolean"
    if isinstance(value, int):
        return "integer"
    if isinstance(value, float):
        return "number"
    if isinstance(value, str):
        return "string"
    if isinstance(value, (list, tuple)):
        return "array"
    return "any"


def format_default(value):
    """Format a default as a TypeScript-compatible source string (or None)."""
    if value is None or value is inspect.Parameter.empty:
        return None
    if callable(value) and not isinstance(value, type):
        return None
    if isinstance(value, bool):
        return "true" if value else "false"
    if isinstance(value, (int, float)):
        return repr(value)
    if isinstance(value, str):
        return json.dumps(value)
    if isinstance(value, (list, tuple)):
        try:
            return json.dumps(list(value))
        except Exception:
            return repr(list(value))
    if isinstance(value, type):
        return json.dumps(value.__name__)
    try:
        return repr(value)
    except Exception:
        return None


def python_literal(value):
    """Python source of a literal value, strings in double quotes as their
    defaults are formatted."""
    if isinstance(value, str):
        return json.dumps(value)
    return repr(value)


def param_options(cls):
    """Allowed values of the parameters of `cls.__init__` that are annotated
    with `typing.Literal`, as Python expressions, by parameter name."""
    try:
        hints = typing.get_type_hints(cls.__init__)
    except Exception:
        hints = getattr(cls.__init__, "__annotations__", {})
    return {
        name: [python_literal(value) for value in typing.get_args(hint)]
        for name, hint in hints.items()
        if typing.get_origin(hint) is typing.Literal
    }


def with_options(params, cls):
    """Parameter dicts of a block with the allowed values of those that have
    a fixed set of them, the others unchanged."""
    options = param_options(cls)
    return [{**p, "options": options[p["name"]]} if p["name"] in options else p for p in params]


def extract_params_from_signature(cls, docstring, infer=None):
    """Extract parameters by introspecting the class __init__ signature.
    `infer(default, name)` gives the param type, `infer_type` by default."""
    infer = infer or infer_type
    out = []
    try:
        sig = inspect.signature(cls.__init__)
    except (TypeError, ValueError):
        return out
    for pname, p in sig.parameters.items():
        if pname == "self":
            continue
        if p.kind in (
            inspect.Parameter.VAR_POSITIONAL,
            inspect.Parameter.VAR_KEYWORD,
        ):
            continue
        out.append({
            "name": pname,
            "default": format_default(p.default),
            "type": infer(None if p.default is inspect.Parameter.empty else p.default, pname),
            "description": param_desc(docstring, pname),
        })
    return out


# --- Port-label normalisation --------------------------------------------


def is_carrier(value):
    """A pathsim `Carrier` port label: a named range of channels, recognised
    by its shape so that introspection needs no pathsim import."""
    return all(hasattr(value, name) for name in ("start", "size", "keys"))


def first_channel(value):
    """Channel a port label starts at, a carrier's first channel."""
    return value.start if is_carrier(value) else value


def process_port_labels(labels):
    """Normalise the `*_port_labels` value into the canonical shape:

    - None -> None (variable/unlimited ports)
    - {}   -> []   (no ports of this type)
    - dict -> list of names, in the order of their first channel
    - list -> the list itself
    """
    if labels is None:
        return None
    if isinstance(labels, dict):
        if not labels:
            return []
        return [name for name, _ in sorted(labels.items(), key=lambda x: first_channel(x[1]))]
    if isinstance(labels, (list, tuple)):
        return list(labels)
    return None


def process_port_buses(labels):
    """Bus structure of every port that is a carrier, by port name: one
    plain signal per channel, named by its key, or by its position for a
    `Vector`. Empty without carriers."""
    if not isinstance(labels, dict):
        return {}
    return {
        name: [
            {"name": str(key), "structure": None}
            for key in (value.keys or range(value.size))
        ]
        for name, value in labels.items()
        if is_carrier(value)
    }


def process_ports(input_labels, output_labels):
    """Ports of a block from its input and output port labels, in the shape
    the editor reads: the port names and the channels of carrier ports."""
    return {
        "inputs": process_port_labels(input_labels),
        "outputs": process_port_labels(output_labels),
        "inputBuses": process_port_buses(input_labels),
        "outputBuses": process_port_buses(output_labels),
    }


def instance_ports(block):
    """Ports of a block instance, which differ from those of its class for
    blocks whose ports depend on their parameters (`port_parameters`).
    None for a pathsim whose `info()` does not report instances."""
    info = block.info()
    if "port_parameters" not in info:
        return None
    return process_ports(info.get("input_port_labels"), info.get("output_port_labels"))


# --- Class detection (runtime needs heuristics) --------------------------


def is_block(cls):
    """Best-effort check: subclass of pathsim's Block."""
    if not inspect.isclass(cls):
        return False
    for base in cls.__mro__[1:]:
        if base.__name__ == "Block" and base.__module__.startswith("pathsim"):
            return True
    return False


def is_event(cls):
    """Best-effort check: pathsim Event subclass or *Event-named class."""
    if not inspect.isclass(cls):
        return False
    name = cls.__name__
    if name.startswith("_"):
        return False
    for base in cls.__mro__[1:]:
        if base.__name__.endswith("Event") and "pathsim" in base.__module__:
            return True
    return name.endswith("Event")


# --- Canonical extraction ------------------------------------------------


def class_icon(cls):
    """SVG icon of a block or event class from `cls.icon()`, None for pathsim
    versions and classes without icons."""
    icon_fn = getattr(cls, "icon", None)
    if not callable(icon_fn):
        return None
    try:
        icon = icon_fn()
    except Exception:
        return None
    return icon if isinstance(icon, str) else None


def has_events(cls):
    """Whether an instance with the default parameters has internal events,
    such as the sampling of a discrete block. False for a block that has no
    such instance."""
    try:
        return bool(getattr(cls(), "events", None))
    except Exception:
        return False


def extract_block(cls):
    """Extract canonical block metadata from a class.

    Uses `cls.info()` when available (the convention for pathsim Block
    subclasses); falls back to signature introspection otherwise.
    """
    raw_doc = cls.__doc__ or ""

    info = None
    info_fn = getattr(cls, "info", None)
    if callable(info_fn):
        try:
            info = info_fn()
        except Exception:
            info = None

    if info is not None:
        rst = (info.get("description") or raw_doc).strip()

        #blocks whose ports depend on their parameters start with the ports
        #of an instance with the default parameters
        port_parameters = list(info.get("port_parameters") or ())
        ports = None
        if port_parameters:
            try:
                ports = instance_ports(cls())
            except Exception:
                ports = None
        if ports is None:
            ports = process_ports(info.get("input_port_labels"), info.get("output_port_labels"))

        params = []
        for pname, meta in (info.get("parameters") or {}).items():
            default = meta.get("default") if isinstance(meta, dict) else None
            params.append({
                "name": pname,
                "default": format_default(default),
                "type": infer_type(default, pname),
                "description": param_desc(rst, pname),
            })
        return {
            "className": cls.__name__,
            "module": cls.__module__,
            "description": first_line(rst),
            "docstringHtml": rst_to_html(rst),
            **ports,
            "portParameters": port_parameters,
            "params": with_options(params, cls),
            "icon": class_icon(cls),
            "hasEvents": has_events(cls),
        }

    # Fallback: signature introspection + class attribute port labels
    return {
        "className": cls.__name__,
        "module": cls.__module__,
        "description": first_line(raw_doc),
        "docstringHtml": rst_to_html(raw_doc),
        **process_ports(getattr(cls, "input_port_labels", None), getattr(cls, "output_port_labels", None)),
        "portParameters": [],
        "params": with_options(extract_params_from_signature(cls, raw_doc), cls),
        "icon": class_icon(cls),
        "hasEvents": has_events(cls),
    }


def infer_event_type(value, name=""):
    """Infer the param type of an event, matching EventParamType in TS."""
    if name.startswith("func") or (callable(value) and not isinstance(value, type)):
        return "callable"
    if isinstance(value, (int, float)):
        return "number"
    if isinstance(value, str):
        return "string"
    if isinstance(value, (list, tuple)) or (name.endswith("_evt") and "time" in name.lower()):
        return "array"
    return "number"


def extract_event(cls):
    """Extract canonical event metadata from a class."""
    raw_doc = cls.__doc__ or ""
    return {
        "className": cls.__name__,
        "module": cls.__module__,
        "description": first_line(raw_doc),
        "docstringHtml": rst_to_html(raw_doc),
        "params": extract_params_from_signature(cls, raw_doc, infer=infer_event_type),
        "icon": class_icon(cls),
    }
