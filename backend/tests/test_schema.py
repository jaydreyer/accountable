import pytest
from sqlalchemy import select, update

from backend.db import SchemaMismatchError, app_meta, check_schema, make_engine
from backend.main import create_app


def test_new_database_gets_version_1(db_path):
    """[X5] a new database records schema version 1"""
    engine = make_engine(db_path)
    assert check_schema(engine) is True
    with engine.connect() as conn:
        assert conn.execute(select(app_meta.c.value).where(app_meta.c.key == "schema_version")).scalar() == "1"
    assert check_schema(engine) is False
    engine.dispose()


def test_other_version_stops_start_up(db_path):
    """[X5] a database with another version stops start-up with a plain message"""
    engine = make_engine(db_path)
    check_schema(engine)
    with engine.begin() as conn:
        conn.execute(update(app_meta).values(value="2"))
    engine.dispose()
    with pytest.raises(SchemaMismatchError) as caught:
        create_app(db_path, test_mode=False)
    assert "npm run seed" in str(caught.value)
    assert "accountable.db.bak" in str(caught.value)
