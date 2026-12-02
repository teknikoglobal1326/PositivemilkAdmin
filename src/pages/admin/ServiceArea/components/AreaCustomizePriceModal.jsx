import React, { useEffect, useState } from "react";
import { Modal, Table, InputNumber, Switch, Button, message, Spin, Input, Tag } from "antd";
import { FaTags, FaSave, FaCheckCircle } from "react-icons/fa";
import { getAreaCustomizePrices, saveAreaCustomizePrices } from "@services/admin/apiServiceArea";
import { getAllProducts } from "@services/apiProduct";

const BASE_URL = import.meta.env.VITE_BASE_URL || "";

function AreaCustomizePriceModal({ isModalOpen, area, onClose }) {
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [products, setProducts] = useState([]);
  const [searchText, setSearchText] = useState("");
  const [globalDuration, setGlobalDuration] = useState(15);

  useEffect(() => {
    if (isModalOpen && area?._id) {
      loadData();
    }
  }, [isModalOpen, area]);

  const loadData = async () => {
    setLoading(true);
    try {
      const [foodList, groceryList, customRes] = await Promise.all([
        getAllProducts("food").catch(() => []),
        getAllProducts("grocery").catch(() => []),
        getAreaCustomizePrices(area._id).catch(() => ({ customizedPrices: [] })),
      ]);

      const combined = [...(Array.isArray(foodList) ? foodList : []), ...(Array.isArray(groceryList) ? groceryList : [])];
      const seen = new Set();
      const availableList = [];
      for (const p of combined) {
        if (p && p._id && !seen.has(String(p._id))) {
          seen.add(String(p._id));
          availableList.push(p);
        }
      }

      const customizedList = customRes?.customizedPrices || [];

      // Map customized prices by productId
      const customMap = new Map();
      customizedList.forEach((item) => {
        const pId = item.productId?._id || item.productId;
        customMap.set(String(pId), item);
      });

      // Merge available products with existing customization
      const merged = availableList.map((prod) => {
        const id = String(prod._id);
        const existing = customMap.get(id);

        const isCustomActive = existing ? existing.status === "active" : false;
        const regMrp = Number(prod.mrp) || 0;
        const regSelling = Number(prod.sellingPrice) || 0;
        const rawSpecificMrp = existing?.specificPincodeMrp ?? existing?.specificpincodemrp;
        const rawSpecificSelling = existing?.specificPincodeSellingPrice ?? existing?.specificpincodesellingprice;

        return {
          _id: prod._id,
          name: prod.name,
          primary_image: prod.primary_image,
          sku: prod.sku,
          unitOfMeasurement: prod.unitOfMeasurement,
          sellingUnit: prod.sellingUnit,
          mrp: regMrp,
          sellingPrice: regSelling,
          enabled: isCustomActive,
          customizeMrp: existing?.customizeMrp !== undefined ? Number(existing.customizeMrp) : regMrp,
          customizeSellingPrice: existing?.customizeSellingPrice !== undefined ? Number(existing.customizeSellingPrice) : regSelling,
          durationDays: existing?.durationDays !== undefined ? Number(existing.durationDays) : 15,
          specificPincodeMrp: rawSpecificMrp !== undefined && rawSpecificMrp !== null ? Number(rawSpecificMrp) : null,
          specificPincodeSellingPrice: rawSpecificSelling !== undefined && rawSpecificSelling !== null ? Number(rawSpecificSelling) : null,
        };
      });

      setProducts(merged);
    } catch (err) {
      console.error(err);
      message.error("Failed to load products and customized pricing.");
    } finally {
      setLoading(false);
    }
  };

  const handleFieldChange = (id, field, value) => {
    setProducts((prev) =>
      prev.map((item) => {
        if (item._id !== id) return item;
        if (field === "enabled" && value) {
          return {
            ...item,
            enabled: true,
            customizeMrp:
              item.customizeMrp !== null && item.customizeMrp !== undefined && item.customizeMrp !== ""
                ? item.customizeMrp
                : item.mrp,
            customizeSellingPrice:
              item.customizeSellingPrice !== null && item.customizeSellingPrice !== undefined && item.customizeSellingPrice !== ""
                ? item.customizeSellingPrice
                : item.sellingPrice,
            durationDays: item.durationDays || globalDuration || 15,
          };
        }
        return { ...item, [field]: value };
      })
    );
  };

  const applyGlobalDuration = () => {
    if (!globalDuration || globalDuration < 1) {
      message.warning("Please enter a valid duration (minimum 1 day).");
      return;
    }
    setProducts((prev) =>
      prev.map((item) => ({
        ...item,
        durationDays: globalDuration,
      }))
    );
    message.success(`Applied duration of ${globalDuration} days to all products.`);
  };

  const toNumberOrNull = (val) =>
    val !== null && val !== undefined && val !== "" && !Number.isNaN(Number(val)) ? Number(val) : null;

  const handleSave = async () => {
    setSaving(true);
    try {
      const payload = products.map((item) => ({
        productId: item._id,
        customizeMrp: toNumberOrNull(item.customizeMrp) ?? Number(item.mrp),
        customizeSellingPrice: toNumberOrNull(item.customizeSellingPrice) ?? Number(item.sellingPrice),
        specificPincodeMrp: toNumberOrNull(item.specificPincodeMrp),
        specificPincodeSellingPrice: toNumberOrNull(item.specificPincodeSellingPrice),
        durationDays: toNumberOrNull(item.durationDays) ?? 15,
        status: item.enabled ? "active" : "inactive",
      }));

      await saveAreaCustomizePrices(area._id, payload);
      message.success("Regional customized prices and durations saved successfully!");
      onClose();
    } catch (err) {
      console.error(err);
      message.error("Failed to save customized prices.");
    } finally {
      setSaving(false);
    }
  };

  const filteredProducts = products.filter((p) => {
    const search = searchText.toLowerCase().trim();
    if (!search) return true;
    return (
      p.name?.toLowerCase().includes(search) ||
      p.sku?.toLowerCase().includes(search) ||
      p.sellingUnit?.toLowerCase().includes(search)
    );
  });

  const columns = [
    {
      title: "Product",
      key: "product",
      width: 195,
      render: (_, record) => {
        const imgSrc = record.primary_image
          ? record.primary_image.startsWith("http")
            ? record.primary_image
            : `${BASE_URL}/${record.primary_image}`
          : "";
        return (
          <div className="flex items-center gap-2">
            {imgSrc ? (
              <img
                src={imgSrc}
                alt={record.name}
                className="w-9 h-9 object-cover rounded border shrink-0"
                onError={(e) => {
                  e.target.style.display = "none";
                }}
              />
            ) : null}
            <div className="min-w-0">
              <div className="font-semibold text-gray-800 text-xs leading-tight truncate" title={record.name}>
                {record.name}
              </div>
              <div className="text-[11px] text-gray-500 truncate">
                {record.sellingUnit || record.unitOfMeasurement || ""}
                {record.sku ? ` • ${record.sku}` : ""}
              </div>
            </div>
          </div>
        );
      },
    },
    {
      title: "Regular Price",
      children: [
        {
          title: "MRP",
          dataIndex: "mrp",
          key: "mrp",
          width: 68,
          align: "center",
          render: (val) => <span className="text-gray-500 text-xs">₹{val}</span>,
        },
        {
          title: "Selling",
          dataIndex: "sellingPrice",
          key: "sellingPrice",
          width: 74,
          align: "center",
          render: (val) => <span className="font-medium text-gray-700 text-xs">₹{val}</span>,
        },
      ],
    },
    {
      title: <span className="text-emerald-700 font-semibold">Regional Offer (With Duration)</span>,
      children: [
        {
          title: "Enable",
          key: "enabled",
          width: 96,
          align: "center",
          render: (_, record) => (
            <div className="flex items-center justify-center gap-1.5">
              <Switch
                size="small"
                checked={record.enabled}
                onChange={(checked) => handleFieldChange(record._id, "enabled", checked)}
              />
              <Tag color={record.enabled ? "success" : "default"} style={{ marginInlineEnd: 0, fontSize: 11, padding: "0 5px" }}>
                {record.enabled ? "Active" : "Off"}
              </Tag>
            </div>
          ),
        },
        {
          title: "Customize MRP",
          key: "customizeMrp",
          width: 98,
          align: "center",
          render: (_, record) => (
            <InputNumber
              size="small"
              min={0}
              value={record.customizeMrp}
              disabled={!record.enabled}
              onChange={(val) => handleFieldChange(record._id, "customizeMrp", val)}
              style={{ width: 84 }}
              prefix="₹"
            />
          ),
        },
        {
          title: "Customize Selling",
          key: "customizeSellingPrice",
          width: 106,
          align: "center",
          render: (_, record) => (
            <InputNumber
              size="small"
              min={0}
              value={record.customizeSellingPrice}
              disabled={!record.enabled}
              onChange={(val) => handleFieldChange(record._id, "customizeSellingPrice", val)}
              style={{ width: 90 }}
              prefix="₹"
            />
          ),
        },
        {
          title: "Duration (Days)",
          key: "durationDays",
          width: 82,
          align: "center",
          render: (_, record) => (
            <InputNumber
              size="small"
              min={1}
              value={record.durationDays}
              disabled={!record.enabled}
              onChange={(val) => handleFieldChange(record._id, "durationDays", val)}
              style={{ width: 64 }}
            />
          ),
        },
      ],
    },
    {
      title: <span className="text-blue-700 font-semibold">Specific Pincode Price</span>,
      children: [
        {
          title: "Pincode MRP",
          key: "specificPincodeMrp",
          width: 102,
          align: "center",
          render: (_, record) => (
            <InputNumber
              size="small"
              min={0}
              placeholder="Optional"
              value={record.specificPincodeMrp}
              onChange={(val) => handleFieldChange(record._id, "specificPincodeMrp", val)}
              style={{ width: 88 }}
              prefix="₹"
            />
          ),
        },
        {
          title: "Pincode Selling",
          key: "specificPincodeSellingPrice",
          width: 108,
          align: "center",
          render: (_, record) => (
            <InputNumber
              size="small"
              min={0}
              placeholder="Optional"
              value={record.specificPincodeSellingPrice}
              onChange={(val) => handleFieldChange(record._id, "specificPincodeSellingPrice", val)}
              style={{ width: 92 }}
              prefix="₹"
            />
          ),
        },
      ],
    },
  ];

  return (
    <Modal
      title={
        <div className="flex items-center gap-2 text-base">
          <FaTags className="text-emerald-600" />
          <span>
            Customize Regional Price & Duration - {area?.city} ({area?.pincode})
          </span>
        </div>
      }
      open={isModalOpen}
      onCancel={onClose}
      centered
      width={1140}
      style={{ maxWidth: "96vw" }}
      styles={{ body: { maxHeight: "76vh", overflowY: "auto", paddingTop: 8, paddingBottom: 8 } }}
      footer={[
        <Button key="cancel" onClick={onClose}>
          Cancel
        </Button>,
        <Button
          key="save"
          type="primary"
          icon={<FaSave />}
          loading={saving}
          onClick={handleSave}
          style={{ backgroundColor: "#059669", borderColor: "#059669" }}
        >
          Save Customize Prices
        </Button>,
      ]}
    >
      <div className="py-1">
        <div className="bg-emerald-50 border border-emerald-200 rounded-lg p-2.5 mb-3 flex flex-wrap items-center justify-between gap-2 text-xs text-emerald-900">
          <div>
            <strong>Region:</strong> {area?.city}, {area?.state} (Pincode: <strong>{area?.pincode}</strong>)
            <div className="text-[11px] text-emerald-700 mt-0.5">
              Enable Regional Offer for duration-based pricing, or set Specific Pincode MRP & Selling Price as permanent/fallback pricing.
            </div>
          </div>
          <div className="flex items-center gap-2">
            <span className="font-medium text-xs text-emerald-800">Set Duration for All:</span>
            <InputNumber
              min={1}
              value={globalDuration}
              onChange={(v) => setGlobalDuration(v)}
              size="small"
              style={{ width: 64 }}
            />
            <Button size="small" type="primary" onClick={applyGlobalDuration} style={{ backgroundColor: "#059669", borderColor: "#059669" }}>
              Apply to All
            </Button>
          </div>
        </div>

        <div className="mb-2.5 flex flex-wrap justify-between items-center gap-2">
          <Input.Search
            placeholder="Search products by name or SKU..."
            value={searchText}
            onChange={(e) => setSearchText(e.target.value)}
            style={{ maxWidth: 280 }}
            size="small"
            allowClear
          />
          <div className="text-xs text-gray-500">
            Total Products: <strong>{products.length}</strong> | Active Offers:{" "}
            <strong>{products.filter((p) => p.enabled).length}</strong> | Specific Pincode:{" "}
            <strong>{products.filter((p) => p.specificPincodeMrp != null || p.specificPincodeSellingPrice != null).length}</strong>
          </div>
        </div>

        {loading ? (
          <div className="flex justify-center items-center py-16">
            <Spin tip="Loading products & regional prices..." />
          </div>
        ) : (
          <Table
            dataSource={filteredProducts}
            columns={columns}
            rowKey="_id"
            bordered
            scroll={{ x: 900 }}
            pagination={{ pageSize: 8, showSizeChanger: false, size: "small" }}
            size="small"
          />
        )}
      </div>
    </Modal>
  );
}

export default AreaCustomizePriceModal;
