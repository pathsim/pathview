"""
Docstring to HTML conversion shared by PathView and the PathSim documentation.

The same file lives in both repositories (pathsim/pathview and pathsim/docs)
and has no imports from either, so that it can move into a shared package
unchanged. Keep the copies identical.
"""

import inspect
import re

_DOI_ROLE = re.compile(r":doi:`([^`]+)`")

_DOCUTILS_SETTINGS = {
    "report_level": 5,
    "halt_level": 5,
    "doctitle_xform": False,
    "initial_header_level": 4,
    "math_output": "MathJax",
    "syntax_highlight": "none",
}


def rst_to_html(rst):
    """Convert a NumPy-style RST docstring to an HTML fragment with docutils.

    Section headings such as Parameters, Inputs or Outputs become
    ``<div class="section">`` blocks with an ``<h4>`` title. Their entries
    become ``<dl class="docutils">`` definition lists, with the type of an
    entry in ``<span class="classifier">``. Math stays LaTeX in
    ``<span class="math">`` and ``<div class="math">`` for KaTeX on the client,
    and code blocks are plain ``<pre>`` for the client highlighter. The Sphinx
    role ``:doi:`` becomes a link to doi.org.

    Returns "" if the docstring is empty, docutils is not installed or the
    conversion fails.
    """
    if not rst or not rst.strip():
        return ""
    try:
        from docutils.core import publish_parts
    except ImportError:
        return ""
    text = _DOI_ROLE.sub(r"`doi:\1 <https://doi.org/\1>`_", inspect.cleandoc(rst))
    try:
        return publish_parts(text, writer_name="html", settings_overrides=_DOCUTILS_SETTINGS)["body"]
    except Exception:
        return ""
