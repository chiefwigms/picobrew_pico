import datetime
import sys

import pytest
from dateutil import tz

from app.main.session_parser import epoch_millis_converter


@pytest.mark.skipif(
    sys.platform == "win32",
    reason="Windows time.localtime() cannot represent pre-1970 timestamps",
)
def test_epoch_millis_converter():
    """Verify that epoch convertion works"""

    local_datetime = epoch_millis_converter(0)
    utc_epoch = datetime.datetime(1970, 1, 1, tzinfo=tz.tzutc())
    assert local_datetime == utc_epoch.astimezone(tz.tzlocal())


def test_epoch_millis_converter_post_1970():
    """Verify the conversion of a representative post-1970 timestamp"""

    local_datetime = epoch_millis_converter(1600000000000)
    utc_epoch = datetime.datetime(2020, 9, 13, 12, 26, 40, tzinfo=tz.tzutc())
    assert local_datetime == utc_epoch.astimezone(tz.tzlocal())
