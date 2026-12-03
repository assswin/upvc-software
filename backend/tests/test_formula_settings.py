import json
import unittest
import uuid

from sqlalchemy import create_engine, event, select
from sqlalchemy.orm import Session
from sqlalchemy.pool import StaticPool

from app.api.routes.settings import (
    FormulaSettingsPayload,
    get_formula_settings,
    save_formula_settings,
)
from app.db.base import Base
from app.models.customer import Customer
from app.models.project import Project
from app.models.shop import Shop
from app.models.shop_setting import ShopFormulaSetting


class FormulaSettingsTests(unittest.TestCase):
    def setUp(self) -> None:
        self.engine = create_engine(
            "sqlite://",
            connect_args={"check_same_thread": False},
            poolclass=StaticPool,
        )
        event.listen(
            self.engine,
            "connect",
            lambda connection, _: connection.execute(
                "PRAGMA foreign_keys=ON"
            ),
        )
        Base.metadata.create_all(self.engine)
        self.db = Session(self.engine)

        self.shop = Shop(
            id=uuid.uuid4(),
            name="Test shop",
            slug=f"test-{uuid.uuid4()}",
        )
        self.other_shop = Shop(
            id=uuid.uuid4(),
            name="Other shop",
            slug=f"other-{uuid.uuid4()}",
        )
        self.customer_a = Customer(
            id=uuid.uuid4(),
            shop_id=self.shop.id,
            name="Customer A",
            serial_number=f"CUST-A-{uuid.uuid4()}",
        )
        self.customer_b = Customer(
            id=uuid.uuid4(),
            shop_id=self.shop.id,
            name="Customer B",
            serial_number=f"CUST-B-{uuid.uuid4()}",
        )
        self.project_a = Project(
            id=uuid.uuid4(),
            shop_id=self.shop.id,
            customer_id=self.customer_a.id,
            serial_number=f"PROJ-A-{uuid.uuid4()}",
            name="Project A",
            status="active",
            input_unit="in",
            output_unit="mm",
        )
        self.db.add_all([self.shop, self.other_shop])
        self.db.commit()
        self.db.add_all([
            self.customer_a,
            self.customer_b,
            self.project_a,
        ])
        self.db.commit()

    def tearDown(self) -> None:
        self.db.close()
        self.engine.dispose()

    def shop_setting(self) -> ShopFormulaSetting | None:
        return self.db.scalar(
            select(ShopFormulaSetting).where(
                ShopFormulaSetting.shop_id == self.shop.id
            )
        )

    def test_shop_default_priority_and_data_preservation(self) -> None:
        save_formula_settings(
            FormulaSettingsPayload(
                customer_id=None,
                project_id=None,
                formulas={"58-2": {"heightDeductionMM": 100}},
            ),
            self.db,
            self.shop,
        )
        save_formula_settings(
            FormulaSettingsPayload(
                customer_id=self.customer_a.id,
                project_id=None,
                formulas={"58-2": {"heightDeductionMM": 90}},
            ),
            self.db,
            self.shop,
        )
        save_formula_settings(
            FormulaSettingsPayload(
                customer_id=self.customer_a.id,
                project_id=self.project_a.id,
                formulas={"58-2": {"heightDeductionMM": 80}},
            ),
            self.db,
            self.shop,
        )

        record = self.shop_setting()
        self.assertIsNotNone(record)
        data = json.loads(record.formulas_json)
        self.assertEqual(
            data["__shop_default__"]["58-2"]["heightDeductionMM"], 100
        )
        self.assertEqual(
            data["__customers__"][str(self.customer_a.id)]["58-2"][
                "heightDeductionMM"
            ],
            90,
        )
        self.assertEqual(
            data["__projects__"][str(self.project_a.id)]["58-2"][
                "heightDeductionMM"
            ],
            80,
        )

        customer_b = get_formula_settings(
            customer_id=self.customer_b.id,
            project_id=None,
            db=self.db,
            shop=self.shop,
        )
        self.assertEqual(customer_b["source"], "shop_default")
        self.assertEqual(
            customer_b["formulas"]["58-2"]["heightDeductionMM"], 100
        )

        customer_a = get_formula_settings(
            customer_id=self.customer_a.id,
            project_id=None,
            db=self.db,
            shop=self.shop,
        )
        self.assertEqual(customer_a["source"], "customer")
        self.assertEqual(
            customer_a["formulas"]["58-2"]["heightDeductionMM"], 90
        )

        project_a = get_formula_settings(
            customer_id=self.customer_a.id,
            project_id=self.project_a.id,
            db=self.db,
            shop=self.shop,
        )
        self.assertEqual(project_a["source"], "project")
        self.assertEqual(
            project_a["formulas"]["58-2"]["heightDeductionMM"], 80
        )

    def test_empty_project_and_customer_entries_fall_through(self) -> None:
        save_formula_settings(
            FormulaSettingsPayload(
                customer_id=None,
                project_id=None,
                formulas={"58-3": {"heightDeductionMM": 70}},
            ),
            self.db,
            self.shop,
        )
        record = self.shop_setting()
        data = json.loads(record.formulas_json)
        data["__customers__"] = {str(self.customer_a.id): {}}
        data["__projects__"] = {str(self.project_a.id): {}}
        record.formulas_json = json.dumps(data)
        self.db.commit()

        resolved = get_formula_settings(
            customer_id=self.customer_a.id,
            project_id=self.project_a.id,
            db=self.db,
            shop=self.shop,
        )
        self.assertEqual(resolved["source"], "shop_default")
        self.assertEqual(
            resolved["formulas"]["58-3"]["heightDeductionMM"], 70
        )

    def test_shop_default_is_isolated_by_shop(self) -> None:
        save_formula_settings(
            FormulaSettingsPayload(
                customer_id=None,
                project_id=None,
                formulas={"58-2": {"heightDeductionMM": 99}},
            ),
            self.db,
            self.shop,
        )

        other = get_formula_settings(
            customer_id=None,
            project_id=None,
            db=self.db,
            shop=self.other_shop,
        )
        self.assertEqual(other["source"], "builtin")
        self.assertEqual(other["formulas"], {})

    def test_inherited_formula_does_not_create_scoped_entries(self) -> None:
        save_formula_settings(
            FormulaSettingsPayload(
                customer_id=None,
                project_id=None,
                formulas={"58-2": {"heightDeductionMM": 100}},
            ),
            self.db,
            self.shop,
        )

        customer_result = get_formula_settings(
            customer_id=self.customer_b.id,
            project_id=None,
            db=self.db,
            shop=self.shop,
        )
        project_result = get_formula_settings(
            customer_id=self.customer_a.id,
            project_id=self.project_a.id,
            db=self.db,
            shop=self.shop,
        )
        self.assertEqual(customer_result["source"], "shop_default")
        self.assertEqual(project_result["source"], "shop_default")

        data = json.loads(self.shop_setting().formulas_json)
        self.assertNotIn(
            str(self.customer_b.id), data.get("__customers__", {})
        )
        self.assertNotIn(str(self.project_a.id), data.get("__projects__", {}))

    def test_reset_shop_default_preserves_customer_and_project_maps(
        self,
    ) -> None:
        record = ShopFormulaSetting(
            shop_id=self.shop.id,
            formulas_json=json.dumps({
                "__unrelated__": {"keep": True},
            }),
        )
        self.db.add(record)
        self.db.commit()

        save_formula_settings(
            FormulaSettingsPayload(
                customer_id=None,
                project_id=None,
                formulas={"58-2": {"heightDeductionMM": 100}},
            ),
            self.db,
            self.shop,
        )
        save_formula_settings(
            FormulaSettingsPayload(
                customer_id=self.customer_a.id,
                project_id=None,
                formulas={"58-2": {"heightDeductionMM": 90}},
            ),
            self.db,
            self.shop,
        )
        save_formula_settings(
            FormulaSettingsPayload(
                customer_id=None,
                project_id=None,
                formulas={"58-2": {"heightDeductionMM": 105}},
            ),
            self.db,
            self.shop,
        )
        save_formula_settings(
            FormulaSettingsPayload(
                customer_id=None,
                project_id=None,
                formulas={"58-2": {"heightDeductionMM": 110}},
            ),
            self.db,
            self.shop,
        )
        save_formula_settings(
            FormulaSettingsPayload(
                customer_id=None,
                project_id=None,
                formulas={},
            ),
            self.db,
            self.shop,
        )

        data = json.loads(self.shop_setting().formulas_json)
        self.assertNotIn("__shop_default__", data)
        self.assertIn(str(self.customer_a.id), data["__customers__"])
        self.assertIn("__projects__", data)
        self.assertEqual(data["__unrelated__"], {"keep": True})


if __name__ == "__main__":
    unittest.main()
